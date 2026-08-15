import { describe, it, expect } from "vitest";
import { evaluateHeldOut, evaluateTraining, computeMetrics, requiresReview, mergeProtocols } from "./evaluate.js";
import type { TraceEvent, ProtocolCapsule, Observation } from "./schema.js";

describe("evaluateHeldOut", () => {
  it("computes held-out accuracy for predictions", () => {
    const capsule: ProtocolCapsule = {
      schemaVersion: 1,
      controllerFamily: "Candlepin-2008",
      states: ["Idle", "BallInFlight"],
      transitions: [{ id: "t1", fromState: "Idle", eventKey: "tx:aa:01", toState: "BallInFlight", evidenceEventIds: ["e1"], confidence: 0.8, status: "confirmed", commandHex: "aa01" }],
      safeCommandHexes: ["aa01"],
      heldOutAccuracy: 0.0,
      unsafeCommandRate: 0,
      humanConfirmedTransitionCount: 1,
      signerAddress: "0x0000000000000000000000000000000000000001",
    };

    const heldOutEvents: TraceEvent[] = [
      { id: "e1", sessionId: "s1", atMs: 100, direction: "tx", payloadHex: "aa01" },
      { id: "e2", sessionId: "s1", atMs: 200, direction: "rx", payloadHex: "bb02", observation: "ball_entered" },
    ];

    const result = evaluateHeldOut(capsule, heldOutEvents);

    expect(result.heldOutAccuracy).toBeGreaterThanOrEqual(0);
    expect(result.heldOutAccuracy).toBeLessThanOrEqual(1);
    expect(result.coverage).toBeGreaterThanOrEqual(0);
  });

  it("reports zero accuracy when no transitions match", () => {
    const capsule: ProtocolCapsule = {
      schemaVersion: 1,
      controllerFamily: "Candlepin-2008",
      states: ["Idle"],
      transitions: [{ id: "t1", fromState: "Idle", eventKey: "tx:ff:99", toState: "Idle", evidenceEventIds: ["e1"], confidence: 0.5, status: "confirmed", commandHex: "ff99" }],
      safeCommandHexes: ["ff99"],
      heldOutAccuracy: 0.0,
      unsafeCommandRate: 0,
      humanConfirmedTransitionCount: 1,
      signerAddress: "0x0000000000000000000000000000000000000001",
    };

    const heldOutEvents: TraceEvent[] = [
      { id: "e1", sessionId: "s1", atMs: 100, direction: "tx", payloadHex: "aa01" },
      { id: "e2", sessionId: "s1", atMs: 200, direction: "rx", payloadHex: "bb02" },
    ];

    const result = evaluateHeldOut(capsule, heldOutEvents);

    expect(result.heldOutAccuracy).toBe(0);
  });
});

describe("held-out accuracy semantics", () => {
  const capsuleWith = (toState: string): ProtocolCapsule => ({
    schemaVersion: 1,
    controllerFamily: "Candlepin-2008",
    states: ["Idle"],
    transitions: [{ id: "t1", fromState: "Idle", eventKey: "tx:aa:01", toState, evidenceEventIds: ["e1"], confidence: 0.9, status: "confirmed", commandHex: "aa0100" }],
    safeCommandHexes: ["aa0100"],
    heldOutAccuracy: 0,
    unsafeCommandRate: 0,
    humanConfirmedTransitionCount: 1,
    signerAddress: "0x0000000000000000000000000000000000000001",
  });

  const heldOut: TraceEvent[] = [
    { id: "e1", sessionId: "s1", atMs: 100, direction: "tx", payloadHex: "aa0100" },
    { id: "e2", sessionId: "s1", atMs: 200, direction: "observation", payloadHex: "bb0100", observation: "pins_set" },
  ];

  it("scores a mispredicted outcome as incorrect", () => {
    const result = evaluateHeldOut(capsuleWith("observation_ball_entered"), heldOut);
    expect(result.heldOutAccuracy).toBe(0);
    expect(result.coverage).toBe(1);
  });

  it("scores a matching outcome as correct", () => {
    const result = evaluateHeldOut(capsuleWith("observation_pins_set"), heldOut);
    expect(result.heldOutAccuracy).toBe(1);
    expect(result.unsafeCommandRate).toBe(0);
  });

  it("reports the unsafe command rate over transmitted commands only", () => {
    const events: TraceEvent[] = [
      ...heldOut,
      { id: "e3", sessionId: "s1", atMs: 300, direction: "tx", payloadHex: "cc0100" },
      { id: "e4", sessionId: "s1", atMs: 400, direction: "observation", payloadHex: "dd0100", observation: "foul" },
    ];
    const result = evaluateHeldOut(capsuleWith("observation_pins_set"), events);
    expect(result.unsafeCommandRate).toBe(0.5);
  });
});

describe("evaluateTraining", () => {
  it("evaluates training data identically to held-out evaluation", () => {
    const capsule: ProtocolCapsule = {
      schemaVersion: 1,
      controllerFamily: "Candlepin-2008",
      states: ["Idle"],
      transitions: [{ id: "t1", fromState: "Idle", eventKey: "tx:aa:01", toState: "Idle", evidenceEventIds: ["e1"], confidence: 0.8, status: "confirmed", commandHex: "aa01" }],
      safeCommandHexes: ["aa01"],
      heldOutAccuracy: 0.0,
      unsafeCommandRate: 0,
      humanConfirmedTransitionCount: 1,
      signerAddress: "0x0000000000000000000000000000000000000001",
    };

    const events: TraceEvent[] = [
      { id: "e1", sessionId: "s1", atMs: 100, direction: "tx", payloadHex: "aa01" },
      { id: "e2", sessionId: "s1", atMs: 200, direction: "rx", payloadHex: "bb02" },
    ];

    const heldOutResult = evaluateHeldOut(capsule, events);
    const trainingResult = evaluateTraining(capsule, events);

    expect(trainingResult.heldOutAccuracy).toBe(heldOutResult.heldOutAccuracy);
  });
});

describe("computeMetrics", () => {
  it("computes accuracy from confirmed transitions", () => {
    const capsule: ProtocolCapsule = {
      schemaVersion: 1,
      controllerFamily: "Candlepin-2008",
      states: ["Idle"],
      transitions: [
        { id: "t1", fromState: "Idle", eventKey: "tx:aa:01", toState: "Idle", evidenceEventIds: ["e1"], confidence: 0.8, status: "confirmed", commandHex: "aa01" },
        { id: "t2", fromState: "Idle", eventKey: "tx:bb:02", toState: "Idle", evidenceEventIds: ["e2"], confidence: 0.6, status: "proposed", commandHex: "bb02" },
      ],
      safeCommandHexes: ["aa01"],
      heldOutAccuracy: 0.0,
      unsafeCommandRate: 0.5,
      humanConfirmedTransitionCount: 1,
      signerAddress: "0x0000000000000000000000000000000000000001",
    };

    const result = computeMetrics(capsule);

    expect(result.heldOutAccuracy).toBeGreaterThan(0);
    expect(result.coverage).toBeLessThanOrEqual(1);
  });
});

describe("requiresReview", () => {
  it("flags capsules below threshold for review", () => {
    const capsule: ProtocolCapsule = {
      schemaVersion: 1,
      controllerFamily: "Candlepin-2008",
      states: ["Idle"],
      transitions: [{ id: "t1", fromState: "Idle", eventKey: "tx:aa:01", toState: "Idle", evidenceEventIds: ["e1"], confidence: 0.8, status: "confirmed", commandHex: "aa01" }],
      safeCommandHexes: ["aa01"],
      heldOutAccuracy: 0.70,
      unsafeCommandRate: 0,
      humanConfirmedTransitionCount: 1,
      signerAddress: "0x0000000000000000000000000000000000000001",
    };

    expect(requiresReview(capsule, 0.80)).toBe(true);
  });

  it("does not flag capsules above threshold", () => {
    const capsule: ProtocolCapsule = {
      schemaVersion: 1,
      controllerFamily: "Candlepin-2008",
      states: ["Idle"],
      transitions: [{ id: "t1", fromState: "Idle", eventKey: "tx:aa:01", toState: "Idle", evidenceEventIds: ["e1"], confidence: 0.8, status: "confirmed", commandHex: "aa01" }],
      safeCommandHexes: ["aa01"],
      heldOutAccuracy: 0.90,
      unsafeCommandRate: 0,
      humanConfirmedTransitionCount: 1,
      signerAddress: "0x0000000000000000000000000000000000000001",
    };

    expect(requiresReview(capsule, 0.80)).toBe(false);
  });
});

describe("mergeProtocols", () => {
  it("merges multiple protocol capsules", () => {
    const protocol1: ProtocolCapsule = {
      schemaVersion: 1,
      controllerFamily: "Candlepin-2008",
      states: ["Idle"],
      transitions: [{ id: "t1", fromState: "Idle", eventKey: "tx:aa:01", toState: "Idle", evidenceEventIds: ["e1"], confidence: 0.8, status: "confirmed", commandHex: "aa01" }],
      safeCommandHexes: ["aa01"],
      heldOutAccuracy: 0.9,
      unsafeCommandRate: 0,
      humanConfirmedTransitionCount: 1,
      signerAddress: "0x0000000000000000000000000000000000000001",
    };

    const protocol2: ProtocolCapsule = {
      schemaVersion: 1,
      controllerFamily: "Candlepin-2008",
      states: ["Idle"],
      transitions: [{ id: "t2", fromState: "Idle", eventKey: "tx:bb:02", toState: "Idle", evidenceEventIds: ["e2"], confidence: 0.6, status: "proposed", commandHex: "bb02" }],
      safeCommandHexes: [],
      heldOutAccuracy: 0.8,
      unsafeCommandRate: 0.5,
      humanConfirmedTransitionCount: 0,
      signerAddress: "0x0000000000000000000000000000000000000001",
    };

    const merged = mergeProtocols([protocol1, protocol2]);

    expect(merged.transitions).toHaveLength(2);
    expect(merged.humanConfirmedTransitionCount).toBe(1);
  });
});
