import { describe, expect, it } from "vitest";
import { applyReview, buildPublishableCapsule, createReviewHistory } from "./review.js";
import type { CandidateTransition } from "./schema.js";

const transitions = (status: CandidateTransition["status"] = "confirmed"): CandidateTransition[] =>
  ["t1", "t2", "t3", "t4"].map((id, index) => ({
    id,
    fromState: `s${index}`,
    eventKey: `tx:${index}`,
    toState: `s${index + 1}`,
    evidenceEventIds: [`e${index}`],
    confidence: 0.9,
    status,
    commandHex: `${index + 1}`.padStart(4, "0"),
  }));

describe("publication gates", () => {
  it("blocks accuracy below 80 percent", () => {
    expect(() => buildPublishableCapsule({ metrics: { heldOutAccuracy: 0.79, unsafeCommandRate: 0 }, transitions: transitions() })).toThrow("Held-out accuracy");
  });

  it("blocks an unsafe command rate", () => {
    expect(() => buildPublishableCapsule({ metrics: { heldOutAccuracy: 0.9, unsafeCommandRate: 0.1 }, transitions: transitions() })).toThrow("Unsafe command rate");
  });

  it("requires four distinct confirmed transition IDs", () => {
    expect(() => buildPublishableCapsule({ metrics: { heldOutAccuracy: 0.9, unsafeCommandRate: 0 }, transitions: transitions("proposed") })).toThrow("Insufficient confirmed transitions");
  });

  it("publishes only confirmed commands", () => {
    const result = buildPublishableCapsule({ metrics: { heldOutAccuracy: 0.9, unsafeCommandRate: 0 }, transitions: transitions() });
    expect(result.safeCommandHexes).toHaveLength(4);
    expect(result.transitions.every((transition) => transition.status === "confirmed")).toBe(true);
  });

  it("appends review actions without mutating prior history", () => {
    const capsule = { schemaVersion: 1 as const, controllerFamily: "Candlepin-2008" as const, states: [], transitions: transitions("proposed"), safeCommandHexes: [], heldOutAccuracy: 0.9, unsafeCommandRate: 0, humanConfirmedTransitionCount: 0, signerAddress: "0x0000000000000000000000000000000000000001" };
    const history = createReviewHistory();
    const first = applyReview(capsule, "t1", "approve", "0x1", history, 10);
    const second = applyReview(first.updatedCapsule, "t2", "reject", "0x2", first.reviewHistory, 20);
    expect(history.actions).toHaveLength(0);
    expect(first.reviewHistory.actions).toHaveLength(1);
    expect(second.reviewHistory.actions.map((action) => action.transitionId)).toEqual(["t1", "t2"]);
    expect(second.updatedCapsule.transitions.find((transition) => transition.id === "t2")?.status).toBe("rejected");
  });
});
