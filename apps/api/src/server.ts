import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { capsuleDigest } from "@blackbox/protocol-crypto";
import { createHash } from "node:crypto";
import { buildPublishableCapsule, applyReview, createReviewHistory, challengeCapsule, evaluateHeldOut, inferProtocol, interpret, CHALLENGE_KINDS, controllerFamilySchema, type CandidateTransition, type ChallengeKind, type ControllerFamily, type TraceEvent } from "@blackbox/protocol-core";
import { getHeldOutFixtures, getTrainingFixtures, getHopperHeldOutFixtures, getHopperTrainingFixtures } from "@blackbox/controller";
import { ProjectRepository } from "./repositories/project-repository.js";
import type { StorageAdapter } from "./adapters/storage.js";
import { FakeStorageAdapter } from "./adapters/storage.fake.js";
import { explainInference } from "./services/explain-inference.js";
import { attestComputeExplanation } from "./services/compute-attestation.js";
import type { ComputeAdapter } from "./adapters/compute.js";
import type { RegistryAdapter } from "./adapters/registry.js";
import type { AgentAdapter } from "./adapters/agents.js";
import { ZeroGAgentAdapter } from "./adapters/agents.js";
import { createZeroGStorageClient, ZeroGStorageAdapter } from "./adapters/storage.js";
import { chainscanUrl, ZeroGRegistryAdapter } from "./adapters/registry.js";
import { ZeroGComputeAdapter } from "./adapters/compute.js";
import { JsonRpcProvider, Wallet } from "ethers";
import { z } from "zod";
import { readProductionConfiguration, readZeroGNetwork, verifyFundedSigner, verifyProductionRegistry } from "./production.js";

export interface ApiDependencies {
  repository?: ProjectRepository;
  storage?: StorageAdapter;
  compute?: ComputeAdapter;
  registry?: RegistryAdapter;
  agents?: AgentAdapter;
  corsOrigin?: string;
}

export function buildApp(dependencies: ApiDependencies = {}): FastifyInstance {
  const repository = dependencies.repository ?? new ProjectRepository();
  const storage = dependencies.storage ?? new FakeStorageAdapter("/tmp/blackbox-commons-storage");
  const registry = dependencies.registry ?? configuredRegistry(process.env.PROTOCOL_CAPSULE_REGISTRY_ADDRESS, readZeroGNetwork(process.env));
  const agents = dependencies.agents ?? configuredAgentRegistry(process.env.CAPSULE_AGENT_REGISTRY_ADDRESS, readZeroGNetwork(process.env));
  const app = Fastify({ logger: false });
  app.register(cors, dependencies.corsOrigin ? { origin: (origin, callback) => callback(null, origin === dependencies.corsOrigin) } : { origin: false });
  app.addHook("onClose", () => repository.close());

  const project = (request: { params: { projectId: string } }) => repository.ensure(request.params.projectId);

  app.get("/health", async () => ({ status: "ok" }));
  app.get<{ Querystring: { family?: string } }>("/controller/fixtures", async (request, reply) => {
    const requested = request.query.family ?? "Candlepin-2008";
    const parsed = controllerFamilySchema.safeParse(requested);
    if (!parsed.success) {
      return reply.code(400).send({ code: "UNKNOWN_CONTROLLER_FAMILY", message: `Unsupported controller family: ${requested}`, supported: controllerFamilySchema.options });
    }
    const hopper = parsed.data === "Hopper-1994";
    const training = hopper ? getHopperTrainingFixtures() : getTrainingFixtures();
    const heldOut = hopper ? getHopperHeldOutFixtures() : getHeldOutFixtures();
    return reply.send({
      controllerFamily: parsed.data,
      training: (training.training_sessions as Array<{ scenario: string; events: TraceEvent[] }>).map(({ scenario, events }) => ({ scenario, events })),
      heldOut: (heldOut.held_out_sessions as Array<{ scenario: string; events: TraceEvent[] }>).map(({ scenario, events }) => ({ scenario, events })),
    });
  });
  app.post<{ Body?: { controllerFamily?: string } }>("/projects", async (request, reply) => {
    const requested = request.body?.controllerFamily ?? "Candlepin-2008";
    const parsed = controllerFamilySchema.safeParse(requested);
    if (!parsed.success) {
      return reply.code(400).send({ code: "UNKNOWN_CONTROLLER_FAMILY", message: `Unsupported controller family: ${requested}`, supported: controllerFamilySchema.options });
    }
    return reply.code(201).send(repository.create(parsed.data));
  });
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
    const capsule = current.capsule ?? { schemaVersion: 1 as const, controllerFamily: current.controllerFamily, states: [], transitions: current.transitions, safeCommandHexes: [], heldOutAccuracy: 0, unsafeCommandRate: 0, humanConfirmedTransitionCount: 0, signerAddress: request.body.reviewerAddress };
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
    const capsule = current.capsule ?? { schemaVersion: 1 as const, controllerFamily: current.controllerFamily, states: [], transitions: current.transitions, safeCommandHexes: [], heldOutAccuracy: 0, unsafeCommandRate: 0, humanConfirmedTransitionCount: current.transitions.filter((transition) => transition.status === "confirmed").length, signerAddress: "0x0000000000000000000000000000000000000000" };
    const metrics = evaluateHeldOut(capsule, request.body?.heldOutEvents ?? current.traces);
    current.metrics = metrics;
    repository.persist(current);
    return reply.send(metrics);
  });
  app.post<{ Params: { projectId: string }; Body?: { kind?: string; heldOutEvents?: TraceEvent[] } }>("/projects/:projectId/challenges", async (request, reply) => {
    const current = project(request);
    const kind = request.body?.kind;
    if (!kind || !(CHALLENGE_KINDS as readonly string[]).includes(kind)) {
      return reply.code(400).send({ code: "UNKNOWN_CHALLENGE", message: `Challenge kind must be one of ${CHALLENGE_KINDS.join(", ")}`, supported: CHALLENGE_KINDS });
    }
    const confirmed = current.transitions.filter((transition) => transition.status === "confirmed");
    if (confirmed.length === 0) {
      return reply.code(409).send({ code: "NO_CONFIRMED_TRANSITIONS", message: "Confirm at least one transition before challenging the protocol" });
    }
    const heldOutEvents = request.body?.heldOutEvents ?? current.traces;
    if (heldOutEvents.length === 0) {
      return reply.code(409).send({ code: "NO_HELD_OUT_EVIDENCE", message: "Import held-out evidence before challenging the protocol" });
    }
    const capsule = { schemaVersion: 1 as const, controllerFamily: current.controllerFamily, states: [], transitions: current.transitions, safeCommandHexes: confirmed.flatMap((transition) => transition.commandHex ? [transition.commandHex] : []), heldOutAccuracy: current.metrics?.heldOutAccuracy ?? 0, unsafeCommandRate: current.metrics?.unsafeCommandRate ?? 0, humanConfirmedTransitionCount: confirmed.length, signerAddress: "0x0000000000000000000000000000000000000000" };
    return reply.send(challengeCapsule(capsule, heldOutEvents, kind as ChallengeKind));
  });
  app.post<{ Params: { projectId: string }; Body?: { signerAddress?: string } }>("/projects/:projectId/publications/prepare", async (request, reply) => {
    const current = project(request);
    const metrics = current.metrics ?? { heldOutAccuracy: 0, unsafeCommandRate: 1 };
    try {
      const capsule = buildPublishableCapsule({ transitions: current.transitions, metrics, signerAddress: request.body?.signerAddress, controllerFamily: current.controllerFamily, states: [] });
      const serialized = JSON.stringify(capsule);
      const digest = capsuleDigest(serialized);
      current.capsule = capsule;
      repository.persist(current);
      return reply.send({ capsule, digest });
    } catch (error) {
      return reply.code(409).send({ code: "PROTOCOL_NOT_PUBLISHABLE", message: error instanceof Error ? error.message : "Protocol quality gates are unmet" });
    }
  });
  app.post<{ Params: { projectId: string }; Body: { capsule: ReturnType<typeof JSON.parse>; envelope: unknown; signerAddress?: string; version?: number } }>("/projects/:projectId/publications", async (request, reply) => {
    const current = project(request);
    try {
      if (!current.capsule) throw new Error("Prepare the project capsule before encrypted publication");
      const capsule = buildPublishableCapsule(request.body.capsule);
      const serialized = JSON.stringify(capsule);
      const digest = capsuleDigest(serialized);
      const preparedDigest = capsuleDigest(JSON.stringify(current.capsule));
      if (digest !== preparedDigest) throw new Error("Submitted capsule does not match the prepared project capsule");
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
  app.get<{ Params: { projectId: string } }>("/projects/:projectId/publications/envelope", async (request, reply) => {
    const current = project(request);
    if (!current.publication) return reply.code(409).send({ code: "PUBLICATION_NOT_PREPARED", message: "No encrypted capsule has been stored for this project" });
    if (!storage.download) {
      return reply.code(501).send({ code: "STORAGE_RETRIEVAL_UNSUPPORTED", message: "The configured storage adapter cannot retrieve objects" });
    }
    try {
      const bytes = await storage.download(current.publication.storageRoot);
      const retrievedDigest = createHash("sha256").update(bytes).digest("hex");
      const envelope = JSON.parse(new TextDecoder().decode(bytes)) as { iv: string; ciphertext: string; tag: string; digest: string };
      if (envelope.digest !== current.publication.digest) {
        return reply.code(409).send({ code: "ENVELOPE_DIGEST_MISMATCH", message: "Retrieved envelope does not match the published capsule digest" });
      }
      return reply.send({ envelope, storageRoot: current.publication.storageRoot, capsuleDigest: current.publication.digest, retrievedBytesDigest: retrievedDigest, version: current.publication.version });
    } catch (error) {
      return reply.code(502).send({ code: "STORAGE_RETRIEVAL_FAILED", message: error instanceof Error ? error.message : "0G Storage retrieval failed" });
    }
  });
  app.post<{ Params: { projectId: string }; Body: { txHash: string } }>("/projects/:projectId/publications/receipt", async (request, reply) => {
    const current = project(request);
    if (!current.publication) return reply.code(409).send({ code: "PUBLICATION_NOT_PREPARED", message: "Prepare an encrypted capsule before recording a receipt" });
    const txHash = z.string().regex(/^0x[0-9a-fA-F]{64}$/).parse(request.body.txHash);
    current.publication = { ...current.publication, txHash };
    repository.persist(current);
    return reply.send({ ...current.publication, explorerUrl: chainscanUrl(txHash, readZeroGNetwork(process.env).explorerUrl) });
  });
  app.post<{ Params: { projectId: string } }>("/projects/:projectId/agents/mint", async (request, reply) => {
    const current = project(request);
    if (!current.publication?.txHash) return reply.code(409).send({ code: "CAPSULE_NOT_ONCHAIN", message: "Publish the capsule on 0G Chain before tokenizing it as an Agentic ID" });
    if (!agents) return reply.code(409).send({ code: "AGENT_REGISTRY_NOT_CONFIGURED", message: "Set CAPSULE_AGENT_REGISTRY_ADDRESS to tokenize capsules as Agentic IDs" });
    const transaction = await agents.buildMintPayload(current.publication.digest, current.publication.version, current.publication.storageRoot);
    current.agent = { sealedKeyBlob: current.publication.storageRoot };
    repository.persist(current);
    return reply.send({ transaction, agentRegistryConfigured: true });
  });
  app.post<{ Params: { projectId: string }; Body: { txHash: string; tokenId?: number } }>("/projects/:projectId/agents/receipt", async (request, reply) => {
    const current = project(request);
    if (!current.agent) return reply.code(409).send({ code: "AGENT_NOT_PREPARED", message: "Prepare the Agentic ID mint before recording a receipt" });
    const parsed = z.string().regex(/^0x[0-9a-fA-F]{64}$/).safeParse(request.body.txHash);
    if (!parsed.success) return reply.code(400).send({ code: "INVALID_TX_HASH", message: "txHash must be a 0x-prefixed 32-byte hex string" });
    const txHash = parsed.data;
    current.agent = { ...current.agent, mintTxHash: txHash, tokenId: request.body.tokenId };
    repository.persist(current);
    return reply.send({ ...current.agent, explorerUrl: chainscanUrl(txHash, readZeroGNetwork(process.env).explorerUrl) });
  });
  app.post<{ Params: { projectId: string } }>("/projects/:projectId/compute-attestation", async (request, reply) => {
    const current = project(request);
    if (current.transitions.length === 0) {
      return reply.code(409).send({ code: "NO_TRANSITIONS", message: "Infer candidate transitions before requesting a Compute attestation" });
    }
    return reply.send(await attestComputeExplanation(dependencies.compute, current.transitions, process.env.ZERO_G_COMPUTE_MODEL));
  });
  app.post<{ Params: { projectId: string } }>("/projects/:projectId/explain", async (request, reply) => {
    const current = project(request);
    if (!dependencies.compute) return reply.send({ explanations: [], nextProbe: { commands: [] }, source: "deterministic-fallback" });
    return reply.send(await explainInference(dependencies.compute, current.transitions));
  });
  return app;
}

type ProjectRecordLabel = { eventId: string; observation: NonNullable<TraceEvent["observation"]> };

function configuredRegistry(address?: string, network = readZeroGNetwork(process.env)): RegistryAdapter | undefined {
  if (!address || !/^0x[0-9a-fA-F]{40}$/.test(address)) return undefined;
  return new ZeroGRegistryAdapter(address, network.chainId, network.explorerUrl);
}

function configuredAgentRegistry(address?: string, network = readZeroGNetwork(process.env)): AgentAdapter | undefined {
  if (!address || !/^0x[0-9a-fA-F]{40}$/.test(address)) return undefined;
  return new ZeroGAgentAdapter(address, network.chainId);
}

export async function startServer(port = Number(process.env.PORT ?? 3000)): Promise<FastifyInstance> {
  const configuration = process.env.NODE_ENV === "production" ? readProductionConfiguration(process.env) : undefined;
  if (configuration) {
    const provider = new JsonRpcProvider(configuration.evmRpcUrl);
    try {
      await verifyProductionRegistry(provider, configuration.registryAddress, configuration.network);
      await verifyFundedSigner(provider, new Wallet(configuration.storagePrivateKey).address);
    } finally {
      provider.destroy();
    }
  }
  const app = buildApp({ ...createProductionDependencies(process.env), corsOrigin: configuration?.webOrigin });
  await app.listen({ port, host: "0.0.0.0" });
  return app;
}

export function createProductionDependencies(environment: NodeJS.ProcessEnv): ApiDependencies {
  if (environment.NODE_ENV !== "production") {
    return environment.BLACKBOX_SQLITE_PATH ? { repository: new ProjectRepository(environment.BLACKBOX_SQLITE_PATH) } : {};
  }
  const configuration = readProductionConfiguration(environment);
  const provider = new JsonRpcProvider(configuration.evmRpcUrl);
  const signer = new Wallet(configuration.storagePrivateKey, provider);
  const dependencies: ApiDependencies = {
    repository: new ProjectRepository(environment.BLACKBOX_SQLITE_PATH ?? "./blackbox-commons.sqlite"),
    storage: new ZeroGStorageAdapter(createZeroGStorageClient({ indexerUrl: configuration.storageIndexerUrl, blockchainRpc: configuration.evmRpcUrl, signer })),
    registry: new ZeroGRegistryAdapter(configuration.registryAddress, configuration.network.chainId, configuration.network.explorerUrl),
  };
  if (environment.CAPSULE_AGENT_REGISTRY_ADDRESS && /^0x[0-9a-fA-F]{40}$/.test(environment.CAPSULE_AGENT_REGISTRY_ADDRESS)) {
    dependencies.agents = new ZeroGAgentAdapter(environment.CAPSULE_AGENT_REGISTRY_ADDRESS, configuration.network.chainId);
  }
  if (environment.ZERO_G_COMPUTE_API_KEY && environment.ZERO_G_COMPUTE_MODEL) {
    dependencies.compute = new ZeroGComputeAdapter({ apiKey: environment.ZERO_G_COMPUTE_API_KEY, model: environment.ZERO_G_COMPUTE_MODEL });
  }
  return dependencies;
}
