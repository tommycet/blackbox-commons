import Fastify, { type FastifyInstance } from "fastify";
import { capsuleDigest } from "@blackbox/protocol-crypto";
import { createHash } from "node:crypto";
import { buildPublishableCapsule, applyReview, createReviewHistory, evaluateHeldOut, inferProtocol, interpret, type CandidateTransition, type TraceEvent } from "@blackbox/protocol-core";
import { ProjectRepository } from "./repositories/project-repository.js";
import type { StorageAdapter } from "./adapters/storage.js";
import { FakeStorageAdapter } from "./adapters/storage.fake.js";
import { explainInference } from "./services/explain-inference.js";
import type { ComputeAdapter } from "./adapters/compute.js";
import type { RegistryAdapter } from "./adapters/registry.js";
import { createZeroGStorageClient, ZeroGStorageAdapter } from "./adapters/storage.js";
import { chainscanUrl, ZeroGRegistryAdapter } from "./adapters/registry.js";
import { ZeroGComputeAdapter } from "./adapters/compute.js";
import { JsonRpcProvider, Wallet } from "ethers";
import { z } from "zod";

export interface ApiDependencies {
  repository?: ProjectRepository;
  storage?: StorageAdapter;
  compute?: ComputeAdapter;
  registry?: RegistryAdapter;
}

export function buildApp(dependencies: ApiDependencies = {}): FastifyInstance {
  const repository = dependencies.repository ?? new ProjectRepository();
  const storage = dependencies.storage ?? new FakeStorageAdapter("/tmp/blackbox-commons-storage");
  const registry = dependencies.registry ?? configuredRegistry(process.env.PROTOCOL_CAPSULE_REGISTRY_ADDRESS);
  const app = Fastify({ logger: false });

  const project = (request: { params: { projectId: string } }) => repository.ensure(request.params.projectId);

  app.get("/health", async () => ({ status: "ok" }));
  app.post("/projects", async (_request, reply) => reply.code(201).send(repository.create()));
  app.post<{ Params: { projectId: string }; Body: { events: TraceEvent[]; labels?: ProjectRecordLabel[] } }>("/projects/:projectId/traces/import", async (request, reply) => {
    const current = project(request);
    current.traces.push(...request.body.events);
    current.labels.push(...(request.body.labels ?? request.body.events.flatMap((event) => event.observation ? [{ eventId: event.id, observation: event.observation }] : [])));
    repository.persist(current);
    return reply.send({ projectId: current.id, imported: request.body.events.length });
  });
  app.post<{ Params: { projectId: string } }>("/projects/:projectId/infer", async (request, reply) => {
    const current = project(request);
    current.transitions = inferProtocol(current.traces, current.labels.filter((label): label is { eventId: string; observation: NonNullable<TraceEvent["observation"]> } => Boolean(label.observation)));
    repository.persist(current);
    return reply.send({ transitions: current.transitions });
  });
  app.post<{ Params: { projectId: string }; Body: { transitionId: string; action: "approve" | "reject"; reviewerAddress: string; notes?: string } }>("/projects/:projectId/reviews", async (request, reply) => {
    const current = project(request);
    const capsule = current.capsule ?? { schemaVersion: 1 as const, controllerFamily: "Candlepin-2008" as const, states: [], transitions: current.transitions, safeCommandHexes: [], heldOutAccuracy: 0, unsafeCommandRate: 0, humanConfirmedTransitionCount: 0, signerAddress: request.body.reviewerAddress };
    const result = applyReview(capsule, request.body.transitionId, request.body.action, request.body.reviewerAddress, current.reviewHistory);
    current.transitions = result.updatedCapsule.transitions;
    current.reviewHistory = result.reviewHistory;
    repository.persist(current);
    return reply.send({ transitionId: request.body.transitionId, status: current.transitions.find((transition) => transition.id === request.body.transitionId)?.status, reviewHistory: current.reviewHistory });
  });
  app.post<{ Params: { projectId: string }; Body: { commandHex: string; events?: TraceEvent[] } }>("/projects/:projectId/probes", async (request, reply) => {
    const current = project(request);
    const { eligibleCommands } = interpret(current.transitions, current.traces);
    const commandHex = request.body?.commandHex;
    if (!commandHex || !eligibleCommands.includes(commandHex)) {
      return reply.code(403).send({ code: "COMMAND_NOT_CONFIRMED", message: "Only human-confirmed safe commands can be probed", eligibleCommands });
    }
    return reply.send({ projectId: current.id, commandHex, events: request.body.events ?? [], eligibleCommands });
  });
  app.post<{ Params: { projectId: string }; Body?: { heldOutEvents?: TraceEvent[] } }>("/projects/:projectId/evaluate", async (request, reply) => {
    const current = project(request);
    const capsule = current.capsule ?? { schemaVersion: 1 as const, controllerFamily: "Candlepin-2008" as const, states: [], transitions: current.transitions, safeCommandHexes: [], heldOutAccuracy: 0, unsafeCommandRate: 0, humanConfirmedTransitionCount: current.transitions.filter((transition) => transition.status === "confirmed").length, signerAddress: "0x0000000000000000000000000000000000000000" };
    const metrics = evaluateHeldOut(capsule, request.body?.heldOutEvents ?? current.traces);
    current.metrics = metrics;
    repository.persist(current);
    return reply.send(metrics);
  });
  app.post<{ Params: { projectId: string }; Body?: { signerAddress?: string } }>("/projects/:projectId/publications/prepare", async (request, reply) => {
    const current = project(request);
    const metrics = current.metrics ?? { heldOutAccuracy: 0, unsafeCommandRate: 1 };
    try {
      const capsule = buildPublishableCapsule({ transitions: current.transitions, metrics, signerAddress: request.body?.signerAddress, states: [] });
      const serialized = JSON.stringify(capsule);
      const digest = capsuleDigest(serialized);
      return reply.send({ capsule, digest });
    } catch (error) {
      return reply.code(409).send({ code: "PROTOCOL_NOT_PUBLISHABLE", message: error instanceof Error ? error.message : "Protocol quality gates are unmet" });
    }
  });
  app.post<{ Params: { projectId: string }; Body: { capsule: ReturnType<typeof JSON.parse>; envelope: unknown; signerAddress?: string; version?: number } }>("/projects/:projectId/publications", async (request, reply) => {
    const current = project(request);
    try {
      const capsule = buildPublishableCapsule(request.body.capsule);
      const serialized = JSON.stringify(capsule);
      const digest = capsuleDigest(serialized);
      const envelope = z.object({ iv: z.string().min(1), ciphertext: z.string().min(1), tag: z.string().min(1), digest: z.string().regex(/^[0-9a-f]{64}$/i) }).parse(request.body.envelope);
      if (envelope.digest !== digest) throw new Error("Encrypted envelope digest does not match the prepared capsule");
      const bytes = new TextEncoder().encode(JSON.stringify(envelope));
      const storageRoot = await storage.upload({ bytes, digest: createHash("sha256").update(bytes).digest("hex") });
      current.capsule = capsule;
      current.publication = { storageRoot, digest, version: request.body?.version ?? 1 };
      repository.persist(current);
      const transaction = registry ? await registry.buildPublishPayload(capsule, digest, storageRoot, current.publication.version) : undefined;
      const registryConfigured = Boolean(registry);
      return reply.code(201).send({ status: "prepared", capsule, storageRoot, digest, version: current.publication.version, transaction, registryConfigured });
    } catch (error) {
      return reply.code(409).send({ code: "PROTOCOL_NOT_PUBLISHABLE", message: error instanceof Error ? error.message : "Protocol quality gates are unmet" });
    }
  });
  app.post<{ Params: { projectId: string }; Body: { txHash: string } }>("/projects/:projectId/publications/receipt", async (request, reply) => {
    const current = project(request);
    if (!current.publication) return reply.code(409).send({ code: "PUBLICATION_NOT_PREPARED", message: "Prepare an encrypted capsule before recording a receipt" });
    const txHash = z.string().regex(/^0x[0-9a-fA-F]{64}$/).parse(request.body.txHash);
    current.publication = { ...current.publication, txHash };
    repository.persist(current);
    return reply.send({ ...current.publication, explorerUrl: chainscanUrl(txHash) });
  });
  app.post<{ Params: { projectId: string } }>("/projects/:projectId/explain", async (request, reply) => {
    const current = project(request);
    if (!dependencies.compute) return reply.send({ explanations: [], nextProbe: { commands: [] }, source: "deterministic-fallback" });
    return reply.send(await explainInference(dependencies.compute, current.transitions));
  });
  return app;
}

type ProjectRecordLabel = { eventId: string; observation: NonNullable<TraceEvent["observation"]> };

function configuredRegistry(address?: string): RegistryAdapter | undefined {
  if (!address || !/^0x[0-9a-fA-F]{40}$/.test(address)) return undefined;
  return new ZeroGRegistryAdapter(address);
}

export async function startServer(port = Number(process.env.PORT ?? 3000)): Promise<FastifyInstance> {
  const app = buildApp(createProductionDependencies(process.env));
  await app.listen({ port, host: "0.0.0.0" });
  return app;
}

export function createProductionDependencies(environment: NodeJS.ProcessEnv): ApiDependencies {
  if (environment.NODE_ENV !== "production") {
    return environment.BLACKBOX_SQLITE_PATH ? { repository: new ProjectRepository(environment.BLACKBOX_SQLITE_PATH) } : {};
  }
  const required = ["ZERO_G_STORAGE_INDEXER_URL", "ZERO_G_EVM_RPC_URL", "ZERO_G_STORAGE_PRIVATE_KEY", "PROTOCOL_CAPSULE_REGISTRY_ADDRESS"] as const;
  for (const name of required) {
    if (!environment[name]) throw new Error(`Missing required production configuration: ${name}`);
  }
  const provider = new JsonRpcProvider(environment.ZERO_G_EVM_RPC_URL);
  const signer = new Wallet(environment.ZERO_G_STORAGE_PRIVATE_KEY!, provider);
  const dependencies: ApiDependencies = {
    repository: new ProjectRepository(environment.BLACKBOX_SQLITE_PATH ?? "./blackbox-commons.sqlite"),
    storage: new ZeroGStorageAdapter(createZeroGStorageClient({ indexerUrl: environment.ZERO_G_STORAGE_INDEXER_URL!, blockchainRpc: environment.ZERO_G_EVM_RPC_URL!, signer })),
    registry: new ZeroGRegistryAdapter(environment.PROTOCOL_CAPSULE_REGISTRY_ADDRESS!),
  };
  if (environment.ZERO_G_COMPUTE_API_KEY && environment.ZERO_G_COMPUTE_MODEL) {
    dependencies.compute = new ZeroGComputeAdapter({ apiKey: environment.ZERO_G_COMPUTE_API_KEY, model: environment.ZERO_G_COMPUTE_MODEL });
  }
  return dependencies;
}
