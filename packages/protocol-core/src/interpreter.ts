import type { TraceEvent, CandidateTransition, ProtocolCapsule, TransitionStatus, Observation } from "./schema.js";
import { inferProtocol } from "./infer.js";

export interface InterpretationResult {
  predictedStateByEvent: Map<string, string>;
  unknownEdges: Array<{ fromEvent: string; toEvent: string }>;
  eligibleCommands: string[];
}

export function interpret(
  transitions: CandidateTransition[],
  events: TraceEvent[],
): InterpretationResult {
  const predictedStateByEvent = new Map<string, string>();
  const unknownEdges: Array<{ fromEvent: string; toEvent: string }> = [];
  const eligibleCommands = new Set<string>();

  const confirmedTransitions = transitions.filter((t) => t.status === "confirmed");
  const proposedTransitions = transitions.filter((t) => t.status === "proposed");

  const transitionByCommand = new Map<string, CandidateTransition>();
  for (const t of confirmedTransitions) {
    if (t.commandHex) {
      transitionByCommand.set(t.commandHex, t);
    }
  }
  for (const t of proposedTransitions) {
    if (t.commandHex && !transitionByCommand.has(t.commandHex)) {
      transitionByCommand.set(t.commandHex, t);
    }
  }
  const confirmedCommands = new Set(confirmedTransitions.flatMap((transition) => transition.commandHex ? [transition.commandHex] : []));

  for (let i = 0; i < events.length - 1; i++) {
    const currentEvent = events[i];
    const nextEvent = events[i + 1];

    let matchingTransition: CandidateTransition | undefined;
    
    if (currentEvent.payloadHex && currentEvent.payloadHex.length >= 4) {
      const opcode = currentEvent.payloadHex.substring(0, 2);
      const length = currentEvent.payloadHex.substring(2, 4);
      const key = `${opcode}${length}`;
      
      matchingTransition = Array.from(transitionByCommand.values()).find(
        (t) => t.commandHex && t.commandHex.startsWith(key),
      );
    }

    if (matchingTransition && matchingTransition.commandHex) {
      predictedStateByEvent.set(nextEvent.id, `state_${matchingTransition.id}`);
      if (confirmedCommands.has(matchingTransition.commandHex)) eligibleCommands.add(matchingTransition.commandHex);
    } else {
      unknownEdges.push({ fromEvent: currentEvent.id, toEvent: nextEvent.id });
    }
  }

  if (events.length > 0 && !predictedStateByEvent.has(events[events.length - 1].id)) {
    predictedStateByEvent.set(events[events.length - 1].id, "terminal_state");
  }

  return {
    predictedStateByEvent,
    unknownEdges,
    eligibleCommands: Array.from(eligibleCommands),
  };
}

export function createProtocolCapsule(
  events: TraceEvent[],
  labels: Array<{ eventId: string; observation: Observation }>,
  signerAddress: string,
): ProtocolCapsule {
  const transitions = inferProtocol(events, labels);
  const confirmedCount = transitions.filter((t) => t.status === "confirmed").length;

  const protocolCapsule: ProtocolCapsule = {
    schemaVersion: 1,
    controllerFamily: "Candlepin-2008" as const,
    states: ["Idle", "BallInFlight", "AwaitingPinset", "PinsetCycling", "ScoreReady", "Fault"],
    transitions,
    safeCommandHexes: [],
    heldOutAccuracy: 0.0,
    unsafeCommandRate: 0.0,
    humanConfirmedTransitionCount: confirmedCount,
    signerAddress,
  };

  const confirmedCommands = new Set(
    transitions.filter((t) => t.status === "confirmed" && t.commandHex).map((t) => t.commandHex!),
  );
  protocolCapsule.safeCommandHexes = Array.from(confirmedCommands);

  return protocolCapsule;
}

export function updateTransitionStatus(
  transitions: CandidateTransition[],
  eventId: string,
  status: TransitionStatus,
): CandidateTransition[] {
  return transitions.map((t) => {
    if (t.id === eventId) {
      return { ...t, status };
    }
    return t;
  });
}
