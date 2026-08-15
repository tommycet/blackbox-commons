import type { TraceEvent, ProtocolCapsule, Observation, CandidateTransition } from "./schema.js";
import { inferProtocol, inferProtocolWithStats } from "./infer.js";
import { interpret } from "./interpreter.js";

export interface EvaluationResult {
  heldOutAccuracy: number;
  unsafeCommandRate: number;
  coverage: number;
  transitionCoverage: Map<string, number>;
}

export function predictedObservation(transition: CandidateTransition): Observation | undefined {
  const prefix = "observation_";
  if (!transition.toState.startsWith(prefix)) return undefined;
  const candidate = transition.toState.slice(prefix.length);
  return (["ball_entered", "pins_set", "cycle_complete", "foul"] as Observation[]).find((observation) => observation === candidate);
}

function signatureOf(event: TraceEvent): string {
  const payloadHex = event.payloadHex ?? "";
  return `${event.direction}:${payloadHex.slice(0, 2) || "00"}:${payloadHex.slice(2, 4) || "00"}`;
}

export function evaluateHeldOut(
  capsule: ProtocolCapsule,
  heldOutEvents: TraceEvent[],
): EvaluationResult {
  const confirmedTransitions = capsule.transitions.filter((transition) => transition.status === "confirmed");
  const confirmedByKey = new Map(confirmedTransitions.map((transition) => [transition.eventKey, transition]));

  let correctPredictions = 0;
  let totalPredictions = 0;
  let transmittedCommands = 0;
  let unsafeCommands = 0;

  const transitionCounts = new Map<string, number>();
  const transitionCorrect = new Map<string, number>();

  for (let index = 0; index < heldOutEvents.length; index += 1) {
    const currentEvent = heldOutEvents[index];
    if (currentEvent.direction !== "tx") continue;
    transmittedCommands += 1;

    const matchingTransition = confirmedByKey.get(signatureOf(currentEvent));
    if (!matchingTransition) {
      unsafeCommands += 1;
      continue;
    }

    const outcome = heldOutEvents
      .slice(index + 1)
      .find((event) => event.sessionId === currentEvent.sessionId && event.observation);
    if (!outcome?.observation) continue;

    totalPredictions += 1;
    transitionCounts.set(matchingTransition.id, (transitionCounts.get(matchingTransition.id) ?? 0) + 1);

    if (predictedObservation(matchingTransition) === outcome.observation) {
      correctPredictions += 1;
      transitionCorrect.set(matchingTransition.id, (transitionCorrect.get(matchingTransition.id) ?? 0) + 1);
    }
  }

  const transitionCoverage = new Map<string, number>();
  for (const [transitionId, count] of transitionCounts) {
    transitionCoverage.set(transitionId, (transitionCorrect.get(transitionId) ?? 0) / count);
  }

  return {
    heldOutAccuracy: totalPredictions > 0 ? correctPredictions / totalPredictions : 0,
    unsafeCommandRate: transmittedCommands > 0 ? unsafeCommands / transmittedCommands : 0,
    coverage: transmittedCommands > 0 ? totalPredictions / transmittedCommands : 0,
    transitionCoverage,
  };
}

export function evaluateTraining(
  capsule: ProtocolCapsule,
  trainingEvents: TraceEvent[],
): EvaluationResult {
  return evaluateHeldOut(capsule, trainingEvents);
}

export function computeMetrics(capsule: ProtocolCapsule): { heldOutAccuracy: number; unsafeCommandRate: number; coverage: number } {
  const confirmedTransitions = capsule.transitions.filter((t) => t.status === "confirmed");
  const safeCommands = new Set(capsule.safeCommandHexes);

  let safeCommandCoverage = 0;
  for (const cmd of safeCommands) {
    if (confirmedTransitions.some((t) => t.commandHex === cmd)) {
      safeCommandCoverage++;
    }
  }

  const accuracy = confirmedTransitions.length > 0 ? safeCommandCoverage / confirmedTransitions.length : 1.0;
  const coverage = capsule.transitions.length > 0 ? confirmedTransitions.length / capsule.transitions.length : 0;
  const totalTransitions = capsule.transitions.length;
  const unsafeCommandRate = totalTransitions > 0 ? (totalTransitions - confirmedTransitions.length) / totalTransitions : 0;

  return {
    heldOutAccuracy: accuracy,
    unsafeCommandRate,
    coverage,
  };
}

export function requiresReview(capsule: ProtocolCapsule, threshold: number = 0.80): boolean {
  return capsule.heldOutAccuracy < threshold;
}

export function mergeProtocols(
  protocols: ProtocolCapsule[],
): ProtocolCapsule {
  const allTransitions = new Map<string, CandidateTransition>();

  for (const protocol of protocols) {
    for (const transition of protocol.transitions) {
      if (!allTransitions.has(transition.id)) {
        allTransitions.set(transition.id, { ...transition });
      } else {
        const existing = allTransitions.get(transition.id)!;
        if (transition.status === "confirmed") {
          existing.status = "confirmed";
        } else if (transition.status === "proposed" && existing.status === "uncertain") {
          existing.status = "proposed";
        }
      }
    }
  }

  const mergedTransitions = Array.from(allTransitions.values());

  return {
    schemaVersion: 1,
    controllerFamily: "Candlepin-2008" as const,
    states: protocols[0]?.states || ["Idle", "BallInFlight", "AwaitingPinset", "PinsetCycling", "ScoreReady", "Fault"],
    transitions: mergedTransitions,
    safeCommandHexes: protocols[0]?.safeCommandHexes || [],
    heldOutAccuracy: protocols[0]?.heldOutAccuracy || 0.0,
    unsafeCommandRate: protocols.reduce((sum, p) => sum + p.unsafeCommandRate, 0) / Math.max(protocols.length, 1),
    humanConfirmedTransitionCount: mergedTransitions.filter((t) => t.status === "confirmed").length,
    signerAddress: protocols[0]?.signerAddress || "0x0000000000000000000000000000000000000000",
  };
}
