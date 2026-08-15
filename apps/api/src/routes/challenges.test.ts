import { describe, expect, it } from "vitest";
import { buildApp } from "../server.js";
import { ProjectRepository } from "../repositories/project-repository.js";
import { getHeldOutFixtures, getTrainingFixtures } from "@blackbox/controller";
import type { TraceEvent } from "@blackbox/protocol-core";

function heldOutEvents(): TraceEvent[] {
  return (getHeldOutFixtures().held_out_sessions as Array<{ events: TraceEvent[] }>).flatMap((session) => session.events);
}

function trainingEvents(): TraceEvent[] {
  return (getTrainingFixtures().training_sessions as Array<{ events: TraceEvent[] }>).flatMap((session) => session.events);
}

async function confirmedProject() {
  const repository = new ProjectRepository();
  const app = buildApp({ repository });
  const project = repository.create();
  await app.inject({ method: "POST", url: `/projects/${project.id}/traces/import`, payload: { events: trainingEvents() } });
  const inferred = await app.inject({ method: "POST", url: `/projects/${project.id}/infer` });
  for (const transition of inferred.json().transitions as Array<{ id: string }>) {
    await app.inject({ method: "POST", url: `/projects/${project.id}/reviews`, payload: { transitionId: transition.id, action: "approve", reviewerAddress: "0x0000000000000000000000000000000000000001" } });
  }
  return { app, projectId: project.id };
}

describe("challenge route", () => {
  it("rejects an unsupported challenge kind", async () => {
    const app = buildApp();
    const response = await app.inject({ method: "POST", url: "/projects/p1/challenges", payload: { kind: "delete-everything" } });
    expect(response.statusCode).toBe(400);
    expect(response.json().code).toBe("UNKNOWN_CHALLENGE");
    await app.close();
  });

  it("requires a confirmed transition before challenging", async () => {
    const app = buildApp();
    const response = await app.inject({ method: "POST", url: "/projects/p1/challenges", payload: { kind: "unknown-command" } });
    expect(response.statusCode).toBe(409);
    expect(response.json().code).toBe("NO_CONFIRMED_TRANSITIONS");
    await app.close();
  });

  it("blocks publication when an unconfirmed frame is challenged", async () => {
    const { app, projectId } = await confirmedProject();
    const response = await app.inject({ method: "POST", url: `/projects/${projectId}/challenges`, payload: { kind: "unknown-command", heldOutEvents: heldOutEvents() } });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ kind: "unknown-command", verdict: "falsified" });
    expect(response.json().unsafeCommandRate).toBeGreaterThan(0);
    await app.close();
  });

  it("keeps publication open for a benign retransmit", async () => {
    const { app, projectId } = await confirmedProject();
    const response = await app.inject({ method: "POST", url: `/projects/${projectId}/challenges`, payload: { kind: "benign-retransmit", heldOutEvents: heldOutEvents() } });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ kind: "benign-retransmit", verdict: "survived", unsafeCommandRate: 0 });
    await app.close();
  });

  it("never mutates the stored project when challenging", async () => {
    const { app, projectId } = await confirmedProject();
    const before = await app.inject({ method: "POST", url: `/projects/${projectId}/publications/prepare` });
    await app.inject({ method: "POST", url: `/projects/${projectId}/challenges`, payload: { kind: "contradicting-outcome", heldOutEvents: heldOutEvents() } });
    const after = await app.inject({ method: "POST", url: `/projects/${projectId}/publications/prepare` });
    expect(after.json().digest).toBe(before.json().digest);
    await app.close();
  });
});
