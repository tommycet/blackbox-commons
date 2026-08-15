import { describe, expect, it } from "vitest";
import { CHALLENGE_KINDS, CHALLENGE_QUESTIONS, applyChallenge, challengeCapsule } from "./challenge.js";
import type { ProtocolCapsule, TraceEvent } from "./schema.js";

const capsule: ProtocolCapsule = {
  schemaVersion: 1,
  controllerFamily: "Candlepin-2008",
  states: [],
  transitions: [
    { id: "t_tx:21:02", fromState: "s0", eventKey: "tx:21:02", toState: "observation_ball_entered", evidenceEventIds: ["e0"], confidence: 1, status: "confirmed", commandHex: "2102000023" },
    { id: "t_tx:43:02", fromState: "s1", eventKey: "tx:43:02", toState: "observation_pins_set", evidenceEventIds: ["e1"], confidence: 1, status: "confirmed", commandHex: "430202084f" },
  ],
  safeCommandHexes: ["2102000023", "430202084f"],
  heldOutAccuracy: 1,
  unsafeCommandRate: 0,
  humanConfirmedTransitionCount: 2,
  signerAddress: "0x0000000000000000000000000000000000000001",
};

const heldOut: TraceEvent[] = [
  { id: "s_e0", sessionId: "s", atMs: 0, direction: "tx", payloadHex: "2102000023" },
  { id: "s_e1", sessionId: "s", atMs: 1, direction: "observation", payloadHex: "3202010c41", observation: "ball_entered" },
  { id: "s_e2", sessionId: "s", atMs: 2, direction: "tx", payloadHex: "430202084f" },
  { id: "s_e3", sessionId: "s", atMs: 3, direction: "observation", payloadHex: "6502050e7a", observation: "pins_set" },
  { id: "s_e4", sessionId: "s", atMs: 4, direction: "rx", payloadHex: "1002000012" },
];

describe("counterfactual challenges", () => {
  it("exposes a question for every supported challenge kind", () => {
    for (const kind of CHALLENGE_KINDS) expect(CHALLENGE_QUESTIONS[kind]).toMatch(/\?$/);
  });

  it("keeps publication open when a harmless response is retransmitted", () => {
    const result = challengeCapsule(capsule, heldOut, "benign-retransmit");
    expect(result.verdict).toBe("survived");
    expect(result.heldOutAccuracy).toBe(1);
    expect(result.unsafeCommandRate).toBe(0);
    expect(result.challengedEventCount).toBe(heldOut.length + 1);
    expect(result.reason).toContain("Publication stays open");
  });

  it("blocks publication when an unconfirmed frame is transmitted", () => {
    const result = challengeCapsule(capsule, heldOut, "unknown-command");
    expect(result.verdict).toBe("falsified");
    expect(result.unsafeCommandRate).toBeGreaterThan(0);
    expect(result.reason).toContain("unconfirmed frame");
  });

  it("injects an unknown command that no confirmed transition covers", () => {
    const challenged = applyChallenge(capsule, heldOut, "unknown-command");
    expect(challenged).toHaveLength(heldOut.length + 1);
    const injected = challenged[challenged.length - 1];
    expect(injected.direction).toBe("tx");
    expect(capsule.safeCommandHexes).not.toContain(injected.payloadHex);
  });

  it("falsifies a confirmed behavior with one contradicting observation", () => {
    const challenged = applyChallenge(capsule, heldOut, "contradicting-outcome");
    expect(challenged).toHaveLength(heldOut.length);
    expect(challenged[1].observation).not.toBe("ball_entered");
    const result = challengeCapsule(capsule, heldOut, "contradicting-outcome");
    expect(result.verdict).toBe("falsified");
    expect(result.falsifiedTransitionIds).toContain("t_tx:21:02");
  });

  it("detects a misattributed outcome when a confirmation is dropped", () => {
    const challenged = applyChallenge(capsule, heldOut, "dropped-confirmation");
    expect(challenged).toHaveLength(heldOut.length - 1);
    const result = challengeCapsule(capsule, heldOut, "dropped-confirmation");
    expect(result.verdict).toBe("falsified");
    expect(result.falsifiedTransitionIds.length).toBeGreaterThan(0);
  });

  it("never reports a transition as both survived and falsified", () => {
    for (const kind of CHALLENGE_KINDS) {
      const result = challengeCapsule(capsule, heldOut, kind);
      const overlap = result.falsifiedTransitionIds.filter((id) => result.survivedTransitionIds.includes(id));
      expect(overlap).toHaveLength(0);
    }
  });
});
