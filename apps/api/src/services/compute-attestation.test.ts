import { describe, expect, it } from "vitest";
import type { CandidateTransition } from "@blackbox/protocol-core";
import { attestComputeExplanation } from "./compute-attestation.js";
import { FakeComputeAdapter, InvalidComputeAdapter } from "../adapters/compute.fake.js";

const candidates: CandidateTransition[] = [
  { id: "t1", fromState: "s0", eventKey: "tx:21:02", toState: "observation_ball_entered", evidenceEventIds: ["e0", "e1"], confidence: 1, status: "confirmed", commandHex: "2102000023" },
  { id: "t2", fromState: "s1", eventKey: "tx:43:02", toState: "observation_pins_set", evidenceEventIds: ["e2"], confidence: 0.5, status: "proposed", commandHex: "430202084f" },
];

describe("0G Compute attestation", () => {
  it("quarantines a suggested probe that no human confirmed", async () => {
    const adapter = new FakeComputeAdapter({ explanations: ["t1 is well supported"], nextProbe: { commands: ["2102000023", "430202084f", "deadbeef"] } });
    const attestation = await attestComputeExplanation(adapter, candidates, "test-model");
    expect(attestation.source).toBe("0g-compute");
    expect(attestation.suggestedProbes).toEqual(["2102000023"]);
    expect(attestation.rejectedProbes).toEqual(["430202084f", "deadbeef"]);
    expect(attestation.advisoryOnly).toBe(true);
    expect(attestation.influencedPublication).toBe(false);
  });

  it("produces a stable prompt digest for identical metadata", async () => {
    const adapter = new FakeComputeAdapter({ explanations: ["a"], nextProbe: { commands: [] } });
    const first = await attestComputeExplanation(adapter, candidates);
    const second = await attestComputeExplanation(adapter, candidates);
    expect(first.promptDigest).toBe(second.promptDigest);
    expect(first.promptDigest).toMatch(/^[0-9a-f]{64}$/);
    expect(first.responseDigest).toMatch(/^[0-9a-f]{64}$/);
  });

  it("changes the response digest when Compute returns different content", async () => {
    const one = await attestComputeExplanation(new FakeComputeAdapter({ explanations: ["one"], nextProbe: { commands: [] } }), candidates);
    const two = await attestComputeExplanation(new FakeComputeAdapter({ explanations: ["two"], nextProbe: { commands: [] } }), candidates);
    expect(one.responseDigest).not.toBe(two.responseDigest);
  });

  it("falls back deterministically when Compute fails, still advisory", async () => {
    const attestation = await attestComputeExplanation(new InvalidComputeAdapter(), candidates);
    expect(attestation.source).toBe("deterministic-fallback");
    expect(attestation.suggestedProbes).toEqual([]);
    expect(attestation.explanations).toHaveLength(candidates.length);
    expect(attestation.influencedPublication).toBe(false);
  });

  it("works with no Compute credential configured", async () => {
    const attestation = await attestComputeExplanation(undefined, candidates);
    expect(attestation.source).toBe("deterministic-fallback");
    expect(attestation.model).toBeUndefined();
    expect(attestation.promptDigest).toMatch(/^[0-9a-f]{64}$/);
  });

  it("never returns a probe command absent from confirmed transitions", async () => {
    const adapter = new FakeComputeAdapter({ explanations: [], nextProbe: { commands: ["ff00ff", "000000"] } });
    const attestation = await attestComputeExplanation(adapter, candidates);
    expect(attestation.suggestedProbes).toEqual([]);
    expect(attestation.rejectedProbes).toEqual(["ff00ff", "000000"]);
  });
});
