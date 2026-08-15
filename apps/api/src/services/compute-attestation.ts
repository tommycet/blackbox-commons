import { createHash } from "node:crypto";
import type { CandidateTransition } from "@blackbox/protocol-core";
import type { ComputeAdapter } from "../adapters/compute.js";

export interface ComputeAttestation {
  source: "0g-compute" | "deterministic-fallback";
  model?: string;
  promptDigest: string;
  responseDigest: string;
  explanations: string[];
  suggestedProbes: string[];
  rejectedProbes: string[];
  advisoryOnly: true;
  influencedPublication: false;
}

/**
 * Runs 0G Compute as a strictly advisory narrator over transition metadata and
 * returns a tamper-evident attestation of exactly what was sent and received.
 *
 * Two invariants are enforced here rather than asserted in prose:
 *  - any suggested probe command not backed by a human-confirmed transition is
 *    moved to `rejectedProbes` and can never be executed;
 *  - the attestation records that Compute output never influences publication.
 */
export async function attestComputeExplanation(
  adapter: ComputeAdapter | undefined,
  candidates: CandidateTransition[],
  model?: string,
): Promise<ComputeAttestation> {
  const metadata = candidates.map(({ id, fromState, eventKey, toState, evidenceEventIds, confidence, status, commandHex }) => ({
    id, fromState, eventKey, toState, evidenceCount: evidenceEventIds.length, confidence, status, commandHex,
  }));
  const promptDigest = digestOf(metadata);
  const confirmedCommands = new Set(
    candidates.filter((candidate) => candidate.status === "confirmed").flatMap((candidate) => candidate.commandHex ? [candidate.commandHex] : []),
  );

  if (!adapter) {
    const explanations = candidates.map((candidate) => `${candidate.id}: ${candidate.status} at ${candidate.confidence.toFixed(2)} confidence over ${candidate.evidenceEventIds.length} evidence events`);
    return { source: "deterministic-fallback", promptDigest, responseDigest: digestOf(explanations), explanations, suggestedProbes: [], rejectedProbes: [], advisoryOnly: true, influencedPublication: false };
  }

  try {
    const computed = await adapter.explain(candidates);
    const suggestedProbes: string[] = [];
    const rejectedProbes: string[] = [];
    for (const command of computed.nextProbe.commands) {
      (confirmedCommands.has(command) ? suggestedProbes : rejectedProbes).push(command);
    }
    return {
      source: "0g-compute",
      ...(model ? { model } : {}),
      promptDigest,
      responseDigest: digestOf(computed),
      explanations: computed.explanations,
      suggestedProbes,
      rejectedProbes,
      advisoryOnly: true,
      influencedPublication: false,
    };
  } catch {
    const explanations = candidates.map((candidate) => `${candidate.id}: ${candidate.status} at ${candidate.confidence.toFixed(2)} confidence`);
    return { source: "deterministic-fallback", promptDigest, responseDigest: digestOf(explanations), explanations, suggestedProbes: [], rejectedProbes: [], advisoryOnly: true, influencedPublication: false };
  }
}

function digestOf(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}
