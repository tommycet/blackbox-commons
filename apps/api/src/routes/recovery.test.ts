import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { capsuleDigest } from "@blackbox/protocol-crypto";
import { buildApp } from "../server.js";
import { ProjectRepository } from "../repositories/project-repository.js";
import { FakeStorageAdapter } from "../adapters/storage.fake.js";
import { FakeRegistryAdapter } from "../adapters/registry.fake.js";

async function publishedProject(directory: string) {
  const repository = new ProjectRepository();
  const app = buildApp({ repository, storage: new FakeStorageAdapter(directory), registry: new FakeRegistryAdapter() });
  const project = repository.create();
  const record = repository.get(project.id)!;
  record.metrics = { heldOutAccuracy: 0.9, unsafeCommandRate: 0 };
  record.transitions = ["t1", "t2", "t3", "t4"].map((id, index) => ({ id, fromState: `s${index}`, eventKey: `tx:${index}`, toState: `s${index + 1}`, evidenceEventIds: [`e${index}`], confidence: 0.9, status: "confirmed" as const, commandHex: `0${index + 1}02` }));
  const prepared = await app.inject({ method: "POST", url: `/projects/${project.id}/publications/prepare` });
  const capsule = prepared.json().capsule;
  const envelope = { iv: "aXY=", ciphertext: "Y2lwaGVy", tag: "dGFn", digest: capsuleDigest(JSON.stringify(capsule)) };
  const publication = await app.inject({ method: "POST", url: `/projects/${project.id}/publications`, payload: { capsule, envelope } });
  return { app, projectId: project.id, envelope, publication };
}

describe("envelope recovery route", () => {
  it("returns the exact ciphertext envelope that was stored", async () => {
    const directory = await mkdtemp(join(tmpdir(), "blackbox-recovery-"));
    try {
      const { app, projectId, envelope, publication } = await publishedProject(directory);
      expect(publication.statusCode).toBe(201);
      const response = await app.inject({ method: "GET", url: `/projects/${projectId}/publications/envelope` });
      expect(response.statusCode).toBe(200);
      expect(response.json().envelope).toEqual(envelope);
      expect(response.json().capsuleDigest).toBe(envelope.digest);
      expect(response.json().storageRoot).toMatch(/^fake:\/\//);
      await app.close();
    } finally { await rm(directory, { recursive: true, force: true }); }
  });

  it("never returns plaintext or a recovery key", async () => {
    const directory = await mkdtemp(join(tmpdir(), "blackbox-recovery-"));
    try {
      const { app, projectId } = await publishedProject(directory);
      const body = (await app.inject({ method: "GET", url: `/projects/${projectId}/publications/envelope` })).json();
      const serialized = JSON.stringify(body).toLowerCase();
      expect(serialized).not.toContain("recoverykey");
      expect(serialized).not.toContain("safecommandhexes");
      expect(Object.keys(body.envelope).sort()).toEqual(["ciphertext", "digest", "iv", "tag"]);
      await app.close();
    } finally { await rm(directory, { recursive: true, force: true }); }
  });

  it("refuses recovery before any capsule is published", async () => {
    const app = buildApp();
    const response = await app.inject({ method: "GET", url: "/projects/p1/publications/envelope" });
    expect(response.statusCode).toBe(409);
    expect(response.json().code).toBe("PUBLICATION_NOT_PREPARED");
    await app.close();
  });

  it("reports a storage failure instead of fabricating an envelope", async () => {
    const repository = new ProjectRepository();
    const failing = { upload: async () => "fake://missing", download: async () => { throw new Error("0G Storage node unreachable"); } };
    const app = buildApp({ repository, storage: failing, registry: new FakeRegistryAdapter() });
    const project = repository.create();
    const record = repository.get(project.id)!;
    record.publication = { storageRoot: "fake://missing", digest: "ab".repeat(32), version: 1 };
    const response = await app.inject({ method: "GET", url: `/projects/${project.id}/publications/envelope` });
    expect(response.statusCode).toBe(502);
    expect(response.json().code).toBe("STORAGE_RETRIEVAL_FAILED");
    await app.close();
  });

  it("rejects an envelope whose digest drifted from the published capsule", async () => {
    const repository = new ProjectRepository();
    const drifted = { upload: async () => "fake://drift", download: async () => new TextEncoder().encode(JSON.stringify({ iv: "x", ciphertext: "y", tag: "z", digest: "cd".repeat(32) })) };
    const app = buildApp({ repository, storage: drifted });
    const project = repository.create();
    repository.get(project.id)!.publication = { storageRoot: "fake://drift", digest: "ab".repeat(32), version: 1 };
    const response = await app.inject({ method: "GET", url: `/projects/${project.id}/publications/envelope` });
    expect(response.statusCode).toBe(409);
    expect(response.json().code).toBe("ENVELOPE_DIGEST_MISMATCH");
    await app.close();
  });
});
