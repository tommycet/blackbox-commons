import type { CandidateTransition, ProtocolCapsule } from "./schema.js";

export interface ReviewAction {
  id: string;
  transitionId: string;
  action: "approve" | "reject";
  reviewerAddress: string;
  atMs: number;
  notes?: string;
}

export interface ReviewHistory {
  actions: ReviewAction[];
}

export interface PublicationMetrics {
  heldOutAccuracy: number;
  unsafeCommandRate: number;
}

export interface PublishInput {
  transitions: CandidateTransition[];
  controllerFamily?: ProtocolCapsule["controllerFamily"];
  metrics: PublicationMetrics;
  signerAddress?: string;
  states?: string[];
  reviewHistory?: ReviewHistory;
  baseCapsule?: ProtocolCapsule;
}

export function createReviewHistory(actions: ReviewAction[] = []): ReviewHistory {
  return { actions: [...actions] };
}

export function applyReview(
  capsule: ProtocolCapsule,
  transitionId: string,
  action: "approve" | "reject",
  reviewerAddress: string,
  history: ReviewHistory = createReviewHistory(),
  atMs = Date.now(),
): { updatedCapsule: ProtocolCapsule; reviewHistory: ReviewHistory } {
  if (!capsule.transitions.some((transition) => transition.id === transitionId)) {
    throw new Error(`Unknown transition: ${transitionId}`);
  }

  const reviewAction: ReviewAction = {
    id: `review-${history.actions.length + 1}`,
    transitionId,
    action,
    reviewerAddress,
    atMs,
  };
  const updatedTransitions: CandidateTransition[] = capsule.transitions.map((transition) =>
    transition.id === transitionId
      ? { ...transition, status: action === "approve" ? "confirmed" : "rejected" }
      : transition,
  );
  const updatedCapsule: ProtocolCapsule = {
    ...capsule,
    transitions: updatedTransitions,
  };

  return {
    updatedCapsule,
    reviewHistory: createReviewHistory([...history.actions, reviewAction]),
  };
}

function normalizeInput(input: ProtocolCapsule | PublishInput): PublishInput {
  if ("metrics" in input) return input;
  return {
    transitions: input.transitions,
    metrics: {
      heldOutAccuracy: input.heldOutAccuracy,
      unsafeCommandRate: input.unsafeCommandRate,
    },
    signerAddress: input.signerAddress,
    states: input.states,
    controllerFamily: input.controllerFamily,
    baseCapsule: input,
  };
}

export function buildPublishableCapsule(
  input: ProtocolCapsule | PublishInput,
  minAccuracy = 0.8,
  maxUnsafeCommandRate = 0,
  minConfirmedTransitions = 4,
): ProtocolCapsule {
  const normalized = normalizeInput(input);
  const { metrics, transitions } = normalized;

  if (metrics.heldOutAccuracy < minAccuracy) {
    throw new Error(`Held-out accuracy below ${minAccuracy}: ${metrics.heldOutAccuracy}`);
  }
  if (metrics.unsafeCommandRate !== maxUnsafeCommandRate) {
    throw new Error(`Unsafe command rate must be exactly ${maxUnsafeCommandRate}: ${metrics.unsafeCommandRate}`);
  }

  const confirmed = transitions.filter((transition) => transition.status === "confirmed");
  const confirmedIds = new Set(confirmed.map((transition) => transition.id));
  if (confirmedIds.size < minConfirmedTransitions) {
    throw new Error(`Insufficient confirmed transitions: ${confirmedIds.size} < ${minConfirmedTransitions}`);
  }

  const safeCommandHexes = [...new Set(
    confirmed.flatMap((transition) => transition.commandHex ? [transition.commandHex] : []),
  )];
  const base = normalized.baseCapsule;
  return {
    schemaVersion: base?.schemaVersion ?? 1,
    controllerFamily: normalized.controllerFamily ?? base?.controllerFamily ?? "Candlepin-2008",
    states: normalized.states ?? base?.states ?? [],
    transitions: confirmed,
    safeCommandHexes,
    heldOutAccuracy: metrics.heldOutAccuracy,
    unsafeCommandRate: metrics.unsafeCommandRate,
    humanConfirmedTransitionCount: confirmedIds.size,
    signerAddress: normalized.signerAddress ?? base?.signerAddress ?? "0x0000000000000000000000000000000000000000",
  };
}

export function getReviewHistory(history: ReviewHistory): ReviewHistory {
  return createReviewHistory(history.actions);
}
