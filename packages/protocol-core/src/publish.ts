import type { ProtocolCapsule } from "./schema.js";
import {
  applyReview,
  buildPublishableCapsule,
  createReviewHistory,
  type PublishInput,
  type ReviewHistory,
} from "./review.js";

export { applyReview, buildPublishableCapsule, createReviewHistory, type ReviewHistory };
export type { PublishInput };

export function buildCapsuleFromReview(
  reviewHistory: ReviewHistory,
  originalCapsule: ProtocolCapsule,
  metrics: { heldOutAccuracy: number; unsafeCommandRate: number } = {
    heldOutAccuracy: originalCapsule.heldOutAccuracy,
    unsafeCommandRate: originalCapsule.unsafeCommandRate,
  },
): ProtocolCapsule {
  let workingCapsule = originalCapsule;
  let history = createReviewHistory();
  for (const action of reviewHistory.actions) {
    const result = applyReview(workingCapsule, action.transitionId, action.action, action.reviewerAddress, history, action.atMs);
    workingCapsule = result.updatedCapsule;
    history = result.reviewHistory;
  }
  const input: PublishInput = { transitions: workingCapsule.transitions, metrics, signerAddress: workingCapsule.signerAddress, states: workingCapsule.states };
  return buildPublishableCapsule(input);
}

export interface PublishableCapsule extends ProtocolCapsule {
  reviewTimestamp: number;
  approvedBy: string[];
}
