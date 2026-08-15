import { describe, expect, it } from "vitest";
import { ProjectRepository } from "../repositories/project-repository.js";
import { buildApp } from "../server.js";

const trace = [
  { id: "tx1", sessionId: "demo", atMs: 0, direction: "tx" as const, payloadHex: "aa0100" },
  { id: "obs1", sessionId: "demo", atMs: 10, direction: "observation" as const, payloadHex: "bb0100", observation: "ball_entered" as const },
];

describe("probe route", () => {
  it("refuses a command without a confirmed transition", async () => {
    const repository = new ProjectRepository();
    const app = buildApp({ repository });
    const project = repository.create();
    const record = repository.get(project.id)!;
    record.traces = trace;
    record.transitions = [{ id: "t1", fromState: "Idle", eventKey: "tx:aa:01", toState: "observation_ball_entered", evidenceEventIds: ["tx1", "obs1"], confidence: 0.9, status: "proposed", commandHex: "aa0100" }];
    const response = await app.inject({ method: "POST", url: `/projects/${project.id}/probes`, payload: { commandHex: "aa0100" } });
    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({ code: "COMMAND_NOT_CONFIRMED" });
    await app.close();
  });

  it("allows a confirmed safe command", async () => {
    const repository = new ProjectRepository();
    const app = buildApp({ repository });
    const project = repository.create();
    const record = repository.get(project.id)!;
    record.traces = trace;
    record.transitions = [{ id: "t1", fromState: "Idle", eventKey: "tx:aa:01", toState: "observation_ball_entered", evidenceEventIds: ["tx1", "obs1"], confidence: 0.9, status: "confirmed", commandHex: "aa0100" }];
    const response = await app.inject({ method: "POST", url: `/projects/${project.id}/probes`, payload: { commandHex: "aa0100" } });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ commandHex: "aa0100" });
    await app.close();
  });
});
