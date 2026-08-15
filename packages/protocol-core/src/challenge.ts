import type { ProtocolCapsule, Observation, TraceEvent } from "./schema.js";
import { evaluateHeldOut, predictedObservation } from "./evaluate.js";

export const CHALLENGE_KINDS = ["benign-retransmit", "unknown-command", "contradicting-outcome", "dropped-confirmation"] as const;
export type ChallengeKind = (typeof CHALLENGE_KINDS)[number];

const OBSERVATIONS: Observation[] = ["ball_entered", "pins_set", "cycle_complete", "foul"];

export interface ChallengeResult {
  kind: ChallengeKind;
  question: string;
  challengedEventCount: number;
  heldOutAccuracy: number;
  unsafeCommandRate: number;
  falsifiedTransitionIds: string[];
  survivedTransitionIds: string[];
  verdict: "survived" | "falsified";
  reason: string;
}

export const CHALLENGE_QUESTIONS: Record<ChallengeKind, string> = {
  "benign-retransmit": "Does a harmless duplicated response leave the protocol intact?",
  "unknown-command": "Does the protocol refuse a frame it has never confirmed?",
  "contradicting-outcome": "Does a single contradicting observation falsify a confirmed behavior?",
  "dropped-confirmation": "Does a dropped confirmation cause a misattributed outcome?",
};

export function signatureOfCommand(event: TraceEvent): string {
  const payloadHex = event.payloadHex ?? "";
  return `${event.direction}:${payloadHex.slice(0, 2) || "00"}:${payloadHex.slice(2, 4) || "00"}`;
}

export function applyChallenge(capsule: ProtocolCapsule, heldOutEvents: TraceEvent[], kind: ChallengeKind): TraceEvent[] {
  const events = heldOutEvents.map((event) => ({ ...event }));
  if (events.length === 0) return events;
  const confirmed = capsule.transitions.filter((transition) => transition.status === "confirmed");
  const confirmedKeys = new Set(confirmed.map((transition) => transition.eventKey));

  if (kind === "benign-retransmit") {
    const duplicated = events.find((event) => event.direction === "rx" && !event.observation)
      ?? events.find((event) => event.direction === "rx");
    if (!duplicated) return events;
    const position = events.indexOf(duplicated);
    const copy: TraceEvent = { ...duplicated, id: `${duplicated.id}_retransmit`, atMs: duplicated.atMs };
    return [...events.slice(0, position + 1), copy, ...events.slice(position + 1)];
  }

  if (kind === "unknown-command") {
    const lastEvent = events[events.length - 1];
    return [...events, { id: `${lastEvent.sessionId}_challenge_unknown`, sessionId: lastEvent.sessionId, atMs: lastEvent.atMs + 1, direction: "tx" as const, payloadHex: unknownPayloadHex(confirmedKeys) }];
  }

  if (kind === "contradicting-outcome") {
    for (let index = 0; index < events.length; index += 1) {
      const command = events[index];
      if (command.direction !== "tx") continue;
      const transition = confirmed.find((candidate) => candidate.eventKey === signatureOfCommand(command));
      if (!transition) continue;
      const outcomeIndex = events.findIndex((event, position) => position > index && event.sessionId === command.sessionId && event.observation);
      if (outcomeIndex === -1) continue;
      const predicted = predictedObservation(transition);
      const contradiction = OBSERVATIONS.find((observation) => observation !== predicted && observation !== events[outcomeIndex].observation)
        ?? OBSERVATIONS.find((observation) => observation !== predicted);
      if (!contradiction) continue;
      events[outcomeIndex] = { ...events[outcomeIndex], observation: contradiction };
      return events;
    }
    return events;
  }

  const firstOutcomeIndex = events.findIndex((event) => event.observation);
  return firstOutcomeIndex === -1 ? events : events.filter((_, index) => index !== firstOutcomeIndex);
}

export function challengeCapsule(
  capsule: ProtocolCapsule,
  heldOutEvents: TraceEvent[],
  kind: ChallengeKind,
  minAccuracy = 0.8,
): ChallengeResult {
  const challengedEvents = applyChallenge(capsule, heldOutEvents, kind);
  const evaluation = evaluateHeldOut(capsule, challengedEvents);
  const falsifiedTransitionIds: string[] = [];
  const survivedTransitionIds: string[] = [];
  for (const [transitionId, accuracy] of evaluation.transitionCoverage) {
    (accuracy < 1 ? falsifiedTransitionIds : survivedTransitionIds).push(transitionId);
  }
  const accuracyFailed = evaluation.heldOutAccuracy < minAccuracy;
  const unsafeFailed = evaluation.unsafeCommandRate !== 0;
  const verdict = accuracyFailed || unsafeFailed ? "falsified" : "survived";
  return {
    kind,
    question: CHALLENGE_QUESTIONS[kind],
    challengedEventCount: challengedEvents.length,
    heldOutAccuracy: evaluation.heldOutAccuracy,
    unsafeCommandRate: evaluation.unsafeCommandRate,
    falsifiedTransitionIds: falsifiedTransitionIds.sort(),
    survivedTransitionIds: survivedTransitionIds.sort(),
    verdict,
    reason: reasonFor(kind, verdict, accuracyFailed, unsafeFailed, evaluation.heldOutAccuracy, evaluation.unsafeCommandRate),
  };
}

function reasonFor(kind: ChallengeKind, verdict: "survived" | "falsified", accuracyFailed: boolean, unsafeFailed: boolean, accuracy: number, unsafeRate: number): string {
  if (verdict === "survived") return `Publication stays open: the protocol absorbed this perturbation at ${(accuracy * 100).toFixed(0)}% accuracy and a ${(unsafeRate * 100).toFixed(0)}% unsafe-command rate.`;
  if (unsafeFailed && accuracyFailed) return `Publication blocked: accuracy fell to ${(accuracy * 100).toFixed(0)}% and the unsafe-command rate rose to ${(unsafeRate * 100).toFixed(0)}%.`;
  if (unsafeFailed) return `Publication blocked: the unsafe-command rate rose to ${(unsafeRate * 100).toFixed(0)}%, so an unconfirmed frame would have been transmitted.`;
  return `Publication blocked: held-out accuracy fell to ${(accuracy * 100).toFixed(0)}%, below the 80% gate.`;
}

function unknownPayloadHex(confirmedKeys: Set<string>): string {
  for (let byte = 0; byte < 256; byte += 1) {
    const opcode = byte.toString(16).padStart(2, "0");
    if (!confirmedKeys.has(`tx:${opcode}:00`)) return `${opcode}00ff`;
  }
  return "ff00ff";
}
