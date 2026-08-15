import { describe, expect, it } from "vitest";
import { buildApp } from "../server.js";
import { ProjectRepository } from "../repositories/project-repository.js";
import { FakeStorageAdapter } from "../adapters/storage.fake.js";
import { FakeRegistryAdapter } from "../adapters/registry.fake.js";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { capsuleDigest } from "@blackbox/protocol-crypto";

describe("publication route", () => {
  it("returns 409 when quality gates are unmet", async () => {
    const app = buildApp();
    const response = await app.inject({ method: "POST", url: "/projects/p1/publications" });
    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({ code: "PROTOCOL_NOT_PUBLISHABLE" });
    await app.close();
  });

  it("creates and imports a project", async () => {
    const app = buildApp();
    const created = await app.inject({ method: "POST", url: "/projects" });
    const project = created.json() as { id: string };
    const imported = await app.inject({ method: "POST", url: `/projects/${project.id}/traces/import`, payload: { events: [] } });
    expect(created.statusCode).toBe(201);
    expect(imported.statusCode).toBe(200);
    await app.close();
  });

  it("prepares encrypted storage and a 0G mainnet transaction", async () => {
    const directory = await mkdtemp(join(tmpdir(), "blackbox-api-publish-"));
    try {
      const repository = new ProjectRepository();
      const app = buildApp({ repository, storage: new FakeStorageAdapter(directory), registry: new FakeRegistryAdapter() });
      const project = repository.create();
      const record = repository.get(project.id)!;
      record.metrics = { heldOutAccuracy: 0.9, unsafeCommandRate: 0 };
      record.transitions = ["t1", "t2", "t3", "t4"].map((id, index) => ({ id, fromState: `s${index}`, eventKey: `tx:${index}`, toState: `s${index + 1}`, evidenceEventIds: [`e${index}`], confidence: 0.9, status: "confirmed" as const, commandHex: `0${index + 1}02` }));
      const prepared = await app.inject({ method: "POST", url: `/projects/${project.id}/publications/prepare` });
      const capsule = prepared.json().capsule;
      const digest = capsuleDigest(JSON.stringify(capsule));
      const response = await app.inject({ method: "POST", url: `/projects/${project.id}/publications`, payload: { version: 1, capsule, envelope: { iv: "client", ciphertext: "client-only", tag: "client", digest } } });
      expect(response.statusCode).toBe(201);
      expect(response.json()).toMatchObject({ status: "prepared", registryConfigured: true, transaction: { chainId: 16661 } });
      await app.close();
    } finally { await rm(directory, { recursive: true, force: true }); }
  });

  it("rejects a ciphertext envelope not bound to the prepared capsule digest", async () => {
    const repository = new ProjectRepository();
    const app = buildApp({ repository });
    const capsule = { schemaVersion: 1, controllerFamily: "Candlepin-2008", states: [], transitions: ["t1", "t2", "t3", "t4"].map((id, index) => ({ id, fromState: `s${index}`, eventKey: `tx:${index}`, toState: `s${index + 1}`, evidenceEventIds: [`e${index}`], confidence: 0.9, status: "confirmed", commandHex: `0${index + 1}02` })), safeCommandHexes: ["0102", "0202", "0302", "0402"], heldOutAccuracy: 0.9, unsafeCommandRate: 0, humanConfirmedTransitionCount: 4, signerAddress: "0x0000000000000000000000000000000000000001" };
    const record = repository.ensure("p1");
    record.capsule = capsule as typeof record.capsule;
    const response = await app.inject({ method: "POST", url: "/projects/p1/publications", payload: { capsule, envelope: { iv: "x", ciphertext: "x", tag: "x", digest: "00".repeat(32) } } });
    expect(response.statusCode).toBe(409);
    expect(response.json().message).toContain("digest");
    await app.close();
  });

  it("omits a signable transaction when no registry address is configured", async () => {
    const directory = await mkdtemp(join(tmpdir(), "blackbox-api-noregistry-"));
    try {
      const repository = new ProjectRepository();
      const app = buildApp({ repository, storage: new FakeStorageAdapter(directory) });
      const project = repository.create();
      const record = repository.get(project.id)!;
      record.transitions = ["t1", "t2", "t3", "t4"].map((id, index) => ({ id, fromState: `s${index}`, eventKey: `tx:${index}`, toState: `s${index + 1}`, evidenceEventIds: [`e${index}`], confidence: 0.9, status: "confirmed" as const, commandHex: `0${index + 1}02` }));
      record.metrics = { heldOutAccuracy: 0.9, unsafeCommandRate: 0 };
      const prepared = await app.inject({ method: "POST", url: `/projects/${project.id}/publications/prepare` });
      const capsule = prepared.json().capsule;
      const digest = capsuleDigest(JSON.stringify(capsule));
      const response = await app.inject({ method: "POST", url: `/projects/${project.id}/publications`, payload: { capsule, envelope: { iv: "x", ciphertext: "x", tag: "x", digest } } });
      expect(response.statusCode).toBe(201);
      expect(response.json()).toMatchObject({ registryConfigured: false });
      expect(response.json().transaction).toBeUndefined();
      await app.close();
    } finally { await rm(directory, { recursive: true, force: true }); }
  });

  it("rejects a publishable client capsule that differs from the prepared project capsule", async () => {
    const repository = new ProjectRepository();
    const app = buildApp({ repository });
    const project = repository.create();
    const record = repository.get(project.id)!;
    record.metrics = { heldOutAccuracy: 0.9, unsafeCommandRate: 0 };
    record.transitions = ["t1", "t2", "t3", "t4"].map((id, index) => ({ id, fromState: `s${index}`, eventKey: `tx:${index}`, toState: `s${index + 1}`, evidenceEventIds: [`e${index}`], confidence: 0.9, status: "confirmed" as const, commandHex: `0${index + 1}02` }));
    const prepared = await app.inject({ method: "POST", url: `/projects/${project.id}/publications/prepare` });
    const capsule = prepared.json().capsule;
    const substituted = { ...capsule, signerAddress: "0x0000000000000000000000000000000000000002" };
    const response = await app.inject({ method: "POST", url: `/projects/${project.id}/publications`, payload: { capsule: substituted, envelope: { iv: "x", ciphertext: "x", tag: "x", digest: capsuleDigest(JSON.stringify(substituted)) } } });
    expect(response.statusCode).toBe(409);
    expect(response.json().message).toContain("prepared project capsule");
    await app.close();
  });
});
