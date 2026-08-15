import type { CandidateTransition, Observation, TraceEvent } from "./schema.js";

export interface InferredProtocol {
  transitions: CandidateTransition[];
  confidence: number;
  supportCount: number;
  comparableCount: number;
}

type Label = { eventId: string; observation: Observation };

type Evidence = { command: TraceEvent; outcome: TraceEvent; observation: Observation };

export function inferProtocol(events: TraceEvent[], labels: Label[]): CandidateTransition[] {
  const labelsById = new Map(labels.map((label) => [label.eventId, label.observation]));
  const bySession = new Map<string, TraceEvent[]>();
  for (const event of events) bySession.set(event.sessionId, [...(bySession.get(event.sessionId) ?? []), event]);

  const evidence: Evidence[] = [];
  for (const sessionEvents of bySession.values()) {
    const ordered = [...sessionEvents].sort((left, right) => left.atMs - right.atMs);
    for (let index = 0; index < ordered.length; index += 1) {
      const command = ordered[index];
      if (command.direction !== "tx" || !command.payloadHex) continue;
      const outcome = ordered.slice(index + 1).find((event) => labelsById.has(event.id));
      const observation = outcome ? labelsById.get(outcome.id) : undefined;
      if (outcome && observation) evidence.push({ command, outcome, observation });
    }
  }

  const grouped = new Map<string, Evidence[]>();
  for (const item of evidence) {
    const key = signature(item.command);
    grouped.set(key, [...(grouped.get(key) ?? []), item]);
  }

  return [...grouped.entries()].map(([eventKey, samples]) => {
    const outcomeCounts = new Map<Observation, number>();
    for (const sample of samples) outcomeCounts.set(sample.observation, (outcomeCounts.get(sample.observation) ?? 0) + 1);
    const [observation, support] = [...outcomeCounts.entries()].sort((left, right) => right[1] - left[1])[0];
    const confidence = support / samples.length;
    const representative = samples.find((sample) => sample.observation === observation)!;
    return {
      id: `t_${eventKey}`,
      fromState: `state_${representative.command.id}`,
      eventKey,
      toState: `observation_${observation}`,
      evidenceEventIds: samples.flatMap((sample) => [sample.command.id, sample.outcome.id]),
      confidence,
      status: "proposed",
      commandHex: representative.command.payloadHex,
    };
  });
}

function signature(event: TraceEvent): string {
  const payloadHex = event.payloadHex ?? "";
  return `${event.direction}:${payloadHex.slice(0, 2) || "00"}:${payloadHex.slice(2, 4) || "00"}`;
}

export function inferProtocolWithStats(events: TraceEvent[], labels: Label[]): InferredProtocol {
  const transitions = inferProtocol(events, labels);
  const supportCount = transitions.reduce((count, transition) => count + transition.evidenceEventIds.length / 2, 0);
  return { transitions, confidence: transitions.length ? transitions.reduce((total, transition) => total + transition.confidence, 0) / transitions.length : 0, supportCount, comparableCount: supportCount };
}
