import { describe, it, expect } from "vitest";
import { interpret, createProtocolCapsule, updateTransitionStatus } from "./interpreter.js";
import type { TraceEvent, CandidateTransition, TransitionStatus, Observation } from "./schema.js";

describe("interpret", () => {
  it("predicts states for events with confirmed transitions", () => {
    const events: TraceEvent[] = [
      { id: "e1", sessionId: "s1", atMs: 100, direction: "tx", payloadHex: "aa01" },
      { id: "e2", sessionId: "s1", atMs: 200, direction: "rx", payloadHex: "bb02", observation: "ball_entered" },
      { id: "e3", sessionId: "s1", atMs: 300, direction: "tx", payloadHex: "cc03" },
    ];

    const transitions: CandidateTransition[] = [
      { id: "t1", fromState: "Idle", eventKey: "tx:aa:01", toState: "BallInFlight", evidenceEventIds: ["e1"], confidence: 0.8, status: "confirmed", commandHex: "aa01" },
    ];

    const result = interpret(transitions, events);

    expect(result.predictedStateByEvent.has("e2")).toBe(true);
    expect(result.eligibleCommands).toContain("aa01");
  });

  it("identifies unknown edges when transitions are missing", () => {
    const events: TraceEvent[] = [
      { id: "e1", sessionId: "s1", atMs: 100, direction: "tx", payloadHex: "aa01" },
      { id: "e2", sessionId: "s1", atMs: 200, direction: "rx", payloadHex: "bb02" },
    ];

    const transitions: CandidateTransition[] = [];

    const result = interpret(transitions, events);

    expect(result.unknownEdges).toHaveLength(1);
    expect(result.unknownEdges[0]).toEqual({
      fromEvent: "e1",
      toEvent: "e2",
    });
  });

  it("marks terminal state for last event", () => {
    const events: TraceEvent[] = [
      { id: "e1", sessionId: "s1", atMs: 100, direction: "tx", payloadHex: "aa01" },
      { id: "e2", sessionId: "s1", atMs: 200, direction: "rx", payloadHex: "bb02" },
    ];

    const transitions: CandidateTransition[] = [];

    const result = interpret(transitions, events);

    expect(result.predictedStateByEvent.get("e2")).toBe("terminal_state");
  });

  it("never marks a proposed command eligible", () => {
    const events: TraceEvent[] = [
      { id: "e1", sessionId: "s1", atMs: 100, direction: "tx", payloadHex: "aa01" },
      { id: "e2", sessionId: "s1", atMs: 200, direction: "rx", payloadHex: "bb02" },
    ];

    const transitions: CandidateTransition[] = [
      { id: "t1", fromState: "Idle", eventKey: "tx:aa:01", toState: "BallInFlight", evidenceEventIds: ["e1"], confidence: 0.9, status: "proposed", commandHex: "aa01" },
    ];

    const result = interpret(transitions, events);

    expect(result.predictedStateByEvent.has("e2")).toBe(true);
    expect(result.eligibleCommands).toEqual([]);
  });
});

describe("createProtocolCapsule", () => {
  it("creates a valid protocol capsule", () => {
    const events: TraceEvent[] = [
      { id: "e1", sessionId: "s1", atMs: 100, direction: "tx", payloadHex: "aa01" },
      { id: "e2", sessionId: "s1", atMs: 200, direction: "rx", payloadHex: "bb02", observation: "ball_entered" },
    ];

    const labels: Array<{ eventId: string; observation: Observation }> = [
      { eventId: "e2", observation: "ball_entered" },
    ];

    const result = createProtocolCapsule(events, labels, "0x0000000000000000000000000000000000000001");

    expect(result.schemaVersion).toBe(1);
    expect(result.controllerFamily).toBe("Candlepin-2008");
    expect(result.states).toHaveLength(6);
    expect(result.humanConfirmedTransitionCount).toBeGreaterThan(-1);
    expect(result.signerAddress).toBe("0x0000000000000000000000000000000000000001");
  });
});

describe("updateTransitionStatus", () => {
  it("updates transition status by ID", () => {
    const transitions: CandidateTransition[] = [
      { id: "t1", fromState: "Idle", eventKey: "tx:aa:01", toState: "Idle", evidenceEventIds: ["e1"], confidence: 0.8, status: "proposed", commandHex: "aa01" },
    ];

    const result = updateTransitionStatus(transitions, "t1", "confirmed");

    expect(result[0].status).toBe("confirmed");
  });

  it("returns unchanged when ID not found", () => {
    const transitions: CandidateTransition[] = [
      { id: "t1", fromState: "Idle", eventKey: "tx:aa:01", toState: "Idle", evidenceEventIds: ["e1"], confidence: 0.8, status: "proposed", commandHex: "aa01" },
    ];

    const result = updateTransitionStatus(transitions, "t99", "confirmed");

    expect(result[0].status).toBe("proposed");
  });
});
