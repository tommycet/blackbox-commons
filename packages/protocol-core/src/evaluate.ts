import type { TraceEvent, ProtocolCapsule, Observation, CandidateTransition } from "./schema.js";
import { inferProtocol, inferProtocolWithStats } from "./infer.js";
import { interpret } from "./interpreter.js";

export interface EvaluationResult {
  heldOutAccuracy: number;
  unsafeCommandRate: number;
  coverage: number;
  transitionCoverage: Map<string, number>;
}

export function evaluateHeldOut(
  capsule: ProtocolCapsule,
  heldOutEvents: TraceEvent[],
): EvaluationResult {
  const { transitions } = capsule;
  const confirmedTransitions = transitions.filter((t) => t.status === "confirmed");

  let correctPredictions = 0;
  let totalPredictions = 0;
  let unsafeCommands = 0;

  const transitionCounts = new Map<string, number>();
  const transitionCorrect = new Map<string, number>();

  for (let i = 0; i < heldOutEvents.length - 1; i++) {
    const currentEvent = heldOutEvents[i];
    const nextEvent = heldOutEvents[i + 1];

    const key = `${currentEvent.direction}:${currentEvent.payloadHex?.substring(0, 2) || "00"}:${
      currentEvent.payloadHex?.substring(2, 4) || "00"
    }`;

    const matchingTransition = confirmedTransitions.find(
      (t) => t.commandHex && t.commandHex.startsWith(key.split(":").slice(0, 2).join("")),
    );

    if (matchingTransition) {
      totalPredictions++;
      const transitionKey = matchingTransition.id;
      transitionCounts.set(transitionKey, (transitionCounts.get(transitionKey) || 0) + 1);

      if (nextEvent.observation) {
        correctPredictions++;
        transitionCorrect.set(transitionKey, (transitionCorrect.get(transitionKey) || 0) + 1);
      }
    }

    if (!matchingTransition && currentEvent.direction === "tx") {
      unsafeCommands++;
    }
  }

  const heldOutAccuracy = totalPredictions > 0 ? correctPredictions / totalPredictions : 0;
  const coverage = heldOutEvents.length > 1 ? totalPredictions / (heldOutEvents.length - 1) : 0;

  const transitionCoverage = new Map<string, number>();
  for (const [key, count] of transitionCounts) {
    transitionCoverage.set(key, (transitionCorrect.get(key) || 0) / count);
  }

  const totalTransitions = heldOutEvents.length - 1;
  const unsafeCommandRate = totalTransitions > 0 ? unsafeCommands / totalTransitions : 0;

  return {
    heldOutAccuracy,
    unsafeCommandRate,
    coverage,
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
