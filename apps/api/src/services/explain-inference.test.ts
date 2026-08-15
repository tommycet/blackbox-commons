import { describe, expect, it } from "vitest";
import type { CandidateTransition } from "@blackbox/protocol-core";
import { FakeComputeAdapter, InvalidComputeAdapter } from "../adapters/compute.fake.js";
import { explainInference } from "./explain-inference.js";

const candidates: CandidateTransition[] = [{ id: "t1", fromState: "Idle", eventKey: "tx:01", toState: "Ready", evidenceEventIds: ["e1"], confidence: 0.9, status: "confirmed", commandHex: "0102" }];

describe("explainInference", () => {
  it("uses deterministic fallback for an invalid compute response", async () => {
    const result = await explainInference(new InvalidComputeAdapter(), candidates);
    expect(result.source).toBe("deterministic-fallback");
    expect(result.nextProbe.commands).toEqual([]);
  });

  it("allows only already confirmed safe commands", async () => {
    const result = await explainInference(new FakeComputeAdapter({ explanations: ["okay"], nextProbe: { commands: ["0102", "ffff"] } }), candidates);
    expect(result.nextProbe.commands).toEqual(["0102"]);
    expect(result.source).toBe("0g-compute");
  });

  it("falls back when compute fails", async () => {
    const result = await explainInference({ explain: async () => { throw new Error("unavailable"); } }, candidates);
    expect(result.source).toBe("deterministic-fallback");
  });
});
