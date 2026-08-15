import { describe, it, expect } from "vitest";
import { protocolCapsuleSchema, traceEventSchema } from "./schema.js";

describe("protocolCapsuleSchema", () => {
  it("rejects a safe command without a confirmed transition", () => {
    expect(() =>
      protocolCapsuleSchema.parse({
        schemaVersion: 1,
        controllerFamily: "Candlepin-2008",
        states: ["s0"],
        transitions: [{ id: "t1", fromState: "s0", eventKey: "tx:aa:03", toState: "s1", evidenceEventIds: ["e1"], confidence: 0.8, status: "proposed", commandHex: "AA03" }],
        safeCommandHexes: ["AA03"],
        heldOutAccuracy: 0.9,
        unsafeCommandRate: 0,
        humanConfirmedTransitionCount: 4,
        signerAddress: "0x0000000000000000000000000000000000000001",
      }),
    ).toThrow();
  });

  it("accepts a safe command backed by a confirmed transition", () => {
    expect(() =>
      protocolCapsuleSchema.parse({
        schemaVersion: 1,
        controllerFamily: "Candlepin-2008",
        states: ["s0", "s1"],
        transitions: [{ id: "t1", fromState: "s0", eventKey: "tx:aa:03", toState: "s1", evidenceEventIds: ["e1"], confidence: 0.8, status: "confirmed", commandHex: "AA03" }],
        safeCommandHexes: ["AA03"],
        heldOutAccuracy: 0.9,
        unsafeCommandRate: 0,
        humanConfirmedTransitionCount: 4,
        signerAddress: "0x0000000000000000000000000000000000000001",
      }),
    ).not.toThrow();
  });

  it("rejects an invalid controller family", () => {
    expect(() =>
      protocolCapsuleSchema.parse({
        schemaVersion: 1,
        controllerFamily: "Unknown-1999",
        states: ["s0"],
        transitions: [],
        safeCommandHexes: [],
        heldOutAccuracy: 0.9,
        unsafeCommandRate: 0,
        humanConfirmedTransitionCount: 0,
        signerAddress: "0x0000000000000000000000000000000000000001",
      }),
    ).toThrow();
  });

  it("rejects a trace event with invalid direction", () => {
    expect(() =>
      traceEventSchema.parse({
        id: "event-1",
        sessionId: "session-1",
        atMs: 1,
        direction: "sideways",
      }),
    ).toThrow();
  });
});
