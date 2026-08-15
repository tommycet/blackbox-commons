import type { TraceEvent, Observation, CandidateTransition, TransitionStatus } from "./schema.js";
import { buildLabeledPaths, buildPrefixTree, mergePrefixTreeNodes, normalizeEvents } from "./normalize.js";

export interface InferredProtocol {
  transitions: CandidateTransition[];
  confidence: number;
  supportCount: number;
  comparableCount: number;
}

export function inferProtocol(
  events: TraceEvent[],
  labels: Array<{ eventId: string; observation: Observation }>,
): CandidateTransition[] {
  const { signatures, eventMap } = normalizeEvents(events);
  const labeledPaths = buildLabeledPaths(events, labels);

  if (labeledPaths.length === 0) {
    return [];
  }

  const prefixTree = buildPrefixTree(labeledPaths);
  const mergedTree = mergePrefixTreeNodes(prefixTree);

  const transitions: CandidateTransition[] = [];
  const transitionMap = new Map<string, { count: number; total: number; eventIds: string[]; fromState: string; toState: string }>();

  for (const path of labeledPaths) {
    for (let i = 0; i < path.path.length - 1; i++) {
      const currentSig = path.path[i];
      const nextSig = path.path[i + 1];

      const key = `${currentSig.direction}:${currentSig.opcode}:${currentSig.length}`;
      const fromState = `state_${path.eventId}`;
      const toState = `state_${path.eventId}_next`;
      
      if (!transitionMap.has(key)) {
        transitionMap.set(key, { count: 0, total: 0, eventIds: [], fromState, toState });
      }
      const entry = transitionMap.get(key)!;
      entry.total++;
      entry.eventIds.push(path.eventId);

      if (nextSig.nearestObservation === path.label) {
        entry.count++;
      }
    }
  }

  for (const [key, entry] of transitionMap) {
    const confidence = entry.total > 0 ? entry.count / entry.total : 0;
    const [direction, opcode, length] = key.split(":");

    if (confidence >= 0.5) {
      transitions.push({
        id: `t_${key}`,
        fromState: entry.fromState,
        eventKey: key,
        toState: entry.toState,
        evidenceEventIds: entry.eventIds,
        confidence,
        status: "proposed",
        commandHex: `${opcode.padStart(2, "0")}${length.padStart(2, "0")}${direction === "rx" ? "01" : direction === "tx" ? "02" : "03"}`,
      });
    }
  }

  return transitions;
}

export function inferProtocolWithStats(
  events: TraceEvent[],
  labels: Array<{ eventId: string; observation: Observation }>,
): InferredProtocol {
  const transitions = inferProtocol(events, labels);

  const labeledPaths = buildLabeledPaths(events, labels);
  const prefixTree = buildPrefixTree(labeledPaths);
  const mergedTree = mergePrefixTreeNodes(prefixTree);

  let supportCount = 0;
  let comparableCount = 0;

  for (const path of labeledPaths) {
    comparableCount++;
    let matched = true;
    for (let i = 0; i < path.path.length - 1; i++) {
      const currentSig = path.path[i];
      const nextSig = path.path[i + 1];

      const key = `${currentSig.direction}:${currentSig.opcode}:${currentSig.length}`;
      const found = transitions.find(
        (t) => t.commandHex && t.commandHex.startsWith(key.split(":").slice(0, 2).join("")),
      );
      if (!found && nextSig.nearestObservation === path.label) {
        matched = false;
        break;
      }
    }
    if (matched) {
      supportCount++;
    }
  }

  return {
    transitions,
    confidence: supportCount / Math.max(comparableCount, 1),
    supportCount,
    comparableCount,
  };
}
