import { describe, expect, it } from "vitest";
import { buildApp } from "../server.js";
import { ProjectRepository } from "../repositories/project-repository.js";
import { FakeStorageAdapter } from "../adapters/storage.fake.js";
import { FakeRegistryAdapter } from "../adapters/registry.fake.js";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TraceEvent } from "@blackbox/protocol-core";

describe("controller family selection", () => {
  it("serves Hopper-1994 fixtures with its own scenarios", async () => {
    const app = buildApp();
    const response = await app.inject({ method: "GET", url: "/controller/fixtures?family=Hopper-1994" });
    expect(response.statusCode).toBe(200);
    const body = response.json() as { controllerFamily: string; training: Array<{ scenario: string }>; heldOut: Array<{ scenario: string }> };
    expect(body.controllerFamily).toBe("Hopper-1994");
    expect(body.training.map((s) => s.scenario)).toEqual(["nominalBatch", "jamClear", "purgeCycle"]);
    expect(body.heldOut.map((s) => s.scenario)).toEqual(["shortWeight", "sensorGlitch"]);
    await app.close();
  });

  it("defaults to Candlepin-2008 when no family is requested", async () => {
    const app = buildApp();
    const body = (await app.inject({ method: "GET", url: "/controller/fixtures" })).json();
    expect(body.controllerFamily).toBe("Candlepin-2008");
    expect(body.training.map((s: { scenario: string }) => s.scenario)).toEqual(["strike", "spare", "faultRecovery"]);
    await app.close();
  });

  it("rejects an unsupported family on both routes", async () => {
    const app = buildApp();
    const fixtures = await app.inject({ method: "GET", url: "/controller/fixtures?family=Nonexistent-1" });
    expect(fixtures.statusCode).toBe(400);
    expect(fixtures.json().code).toBe("UNKNOWN_CONTROLLER_FAMILY");
    expect(fixtures.json().supported).toContain("Hopper-1994");
    const project = await app.inject({ method: "POST", url: "/projects", payload: { controllerFamily: "Nonexistent-1" } });
    expect(project.statusCode).toBe(400);
    await app.close();
  });

  it("emits frames that differ from Candlepin for the same pipeline", async () => {
    const app = buildApp();
    const hopper = (await app.inject({ method: "GET", url: "/controller/fixtures?family=Hopper-1994" })).json();
    const candlepin = (await app.inject({ method: "GET", url: "/controller/fixtures" })).json();
    const hopperHex = new Set((hopper.training as Array<{ events: TraceEvent[] }>).flatMap((s) => s.events.map((e) => e.payloadHex)));
    const candlepinHex = new Set((candlepin.training as Array<{ events: TraceEvent[] }>).flatMap((s) => s.events.map((e) => e.payloadHex)));
    for (const hex of hopperHex) expect(candlepinHex.has(hex)).toBe(false);
    await app.close();
  });

  it("publishes a Hopper capsule end to end carrying its own family", async () => {
    const directory = await mkdtemp(join(tmpdir(), "blackbox-hopper-"));
    try {
      const repository = new ProjectRepository();
      const app = buildApp({ repository, storage: new FakeStorageAdapter(directory), registry: new FakeRegistryAdapter() });
      const created = await app.inject({ method: "POST", url: "/projects", payload: { controllerFamily: "Hopper-1994" } });
      expect(created.statusCode).toBe(201);
      const id = created.json().id as string;

      const fixtures = (await app.inject({ method: "GET", url: "/controller/fixtures?family=Hopper-1994" })).json();
      const training = (fixtures.training as Array<{ events: TraceEvent[] }>).flatMap((s) => s.events);
      const heldOut = (fixtures.heldOut as Array<{ events: TraceEvent[] }>).flatMap((s) => s.events);
      await app.inject({ method: "POST", url: `/projects/${id}/traces/import`, payload: { events: training } });
      const inferred = await app.inject({ method: "POST", url: `/projects/${id}/infer` });
      const transitions = inferred.json().transitions as Array<{ id: string }>;
      expect(transitions.length).toBeGreaterThanOrEqual(3);
      for (const t of transitions) {
        await app.inject({ method: "POST", url: `/projects/${id}/reviews`, payload: { transitionId: t.id, action: "approve", reviewerAddress: "0x0000000000000000000000000000000000000001" } });
      }
      await app.inject({ method: "POST", url: `/projects/${id}/evaluate`, payload: { heldOutEvents: heldOut } });
      const prepared = await app.inject({ method: "POST", url: `/projects/${id}/publications/prepare` });
      expect(prepared.statusCode).toBe(200);
      expect(prepared.json().capsule.controllerFamily).toBe("Hopper-1994");
      await app.close();
    } finally { await rm(directory, { recursive: true, force: true }); }
  });
});
