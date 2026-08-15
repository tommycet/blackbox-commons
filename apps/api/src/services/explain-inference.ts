import type { CandidateTransition } from "@blackbox/protocol-core";
import type { ComputeAdapter } from "../adapters/compute.js";

export interface ExplainInferenceResult {
  explanations: string[];
  nextProbe: { commands: string[] };
  source: "0g-compute" | "deterministic-fallback";
}

export async function explainInference(adapter: ComputeAdapter, candidates: CandidateTransition[]): Promise<ExplainInferenceResult> {
  const safeCommands = new Set(candidates.filter((candidate) => candidate.status === "confirmed").flatMap((candidate) => candidate.commandHex ? [candidate.commandHex] : []));
  const fallback: ExplainInferenceResult = {
    explanations: candidates.map((candidate) => `${candidate.id}: ${candidate.status} (${candidate.confidence.toFixed(2)})`),
    nextProbe: { commands: [] },
    source: "deterministic-fallback",
  };
  try {
    const computed = await adapter.explain(candidates);
    const commands = computed.nextProbe.commands.filter((command) => safeCommands.has(command));
    return { explanations: computed.explanations, nextProbe: { commands }, source: "0g-compute" };
  } catch {
    return fallback;
  }
}
