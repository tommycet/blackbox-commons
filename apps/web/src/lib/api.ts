import type { ChallengeKind, ChallengeResult, TraceEvent } from "@blackbox/protocol-core";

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

export interface ControllerFixtures {
  controllerFamily: string;
  training: Array<{ scenario: string; events: TraceEvent[] }>;
  heldOut: Array<{ scenario: string; events: TraceEvent[] }>;
}

export type ApiClient = {
  controllerFixtures(family?: string): Promise<ControllerFixtures>;
  createProject(controllerFamily?: string): Promise<{ id: string }>;
  importTrace(projectId: string, events: unknown[]): Promise<void>;
  preparePublication(projectId: string): Promise<{ capsule: unknown; digest: string }>;
  publishEnvelope(projectId: string, capsule: unknown, envelope: unknown): Promise<{ storageRoot: string; digest: string; version: number; transaction?: { chainId: number; to: string; data: string; value?: string } }>;
  recordReceipt(projectId: string, txHash: string): Promise<void>;
  runProbe(projectId: string, commandHex: string): Promise<{ commandHex: string }>;
  infer(projectId: string): Promise<{ transitions: unknown[] }>;
  review(projectId: string, transitionId: string, action: "approve" | "reject"): Promise<{ status: string }>;
  evaluate(projectId: string, heldOutEvents: unknown[]): Promise<{ heldOutAccuracy: number; unsafeCommandRate: number }>;
  challenge(projectId: string, kind: ChallengeKind, heldOutEvents: unknown[]): Promise<ChallengeResult>;
  publicationEnvelope(projectId: string): Promise<{ envelope: { iv: string; ciphertext: string; tag: string; digest: string }; storageRoot: string; capsuleDigest: string; version: number }>;
  computeAttestation(projectId: string): Promise<ComputeAttestation>;
  mintAgent(projectId: string): Promise<{ transaction?: { chainId: number; to: string; data: string; value?: string }; agentRegistryConfigured: boolean }>;
  recordAgentReceipt(projectId: string, txHash: string, tokenId?: number): Promise<{ mintTxHash: string; tokenId?: number; explorerUrl: string }>;
};

export const api: ApiClient = {
  async controllerFixtures(family) {
    const query = family ? `?family=${encodeURIComponent(family)}` : "";
    const response = await fetch(`${apiBaseUrl()}/controller/fixtures${query}`);
    if (!response.ok) throw new Error("Could not load synthetic controller fixtures");
    return response.json();
  },
  async createProject(controllerFamily) {
    const response = await fetch(`${apiBaseUrl()}/projects`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(controllerFamily ? { controllerFamily } : {}) });
    if (!response.ok) throw new Error("Could not create project");
    return response.json();
  },
  async importTrace(projectId, events) {
    const response = await fetch(`${apiBaseUrl()}/projects/${projectId}/traces/import`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ events }) });
    if (!response.ok) throw new Error("Could not import trace");
  },
  async preparePublication(projectId) {
    const response = await fetch(`${apiBaseUrl()}/projects/${projectId}/publications/prepare`, { method: "POST" });
    if (!response.ok) throw new Error("Protocol is not publishable");
    return response.json();
  },
  async publishEnvelope(projectId, capsule, envelope) {
    const response = await fetch(`${apiBaseUrl()}/projects/${projectId}/publications`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ capsule, envelope }) });
    if (!response.ok) throw new Error("Could not store encrypted capsule");
    return response.json();
  },
  async infer(projectId) { const response = await fetch(`${apiBaseUrl()}/projects/${projectId}/infer`, { method: "POST" }); if (!response.ok) throw new Error("Could not infer protocol"); return response.json(); },
  async review(projectId, transitionId, action) { const response = await fetch(`${apiBaseUrl()}/projects/${projectId}/reviews`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ transitionId, action, reviewerAddress: "0x0000000000000000000000000000000000000001" }) }); if (!response.ok) throw new Error("Could not record review"); return response.json(); },
  async evaluate(projectId, heldOutEvents) { const response = await fetch(`${apiBaseUrl()}/projects/${projectId}/evaluate`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ heldOutEvents }) }); if (!response.ok) throw new Error("Could not evaluate protocol"); return response.json(); },
  async runProbe(projectId, commandHex) { const response = await fetch(`${apiBaseUrl()}/projects/${projectId}/probes`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ commandHex }) }); if (!response.ok) throw new Error("Command is not confirmed safe"); return response.json(); },
  async computeAttestation(projectId) {
    const response = await fetch(`${apiBaseUrl()}/projects/${projectId}/compute-attestation`, { method: "POST" });
    if (!response.ok) throw new Error(((await response.json().catch(() => ({}))) as { message?: string }).message ?? "Could not obtain a Compute attestation");
    return response.json();
  },
  async publicationEnvelope(projectId) {
    const response = await fetch(`${apiBaseUrl()}/projects/${projectId}/publications/envelope`);
    if (!response.ok) throw new Error(((await response.json().catch(() => ({}))) as { message?: string }).message ?? "Could not retrieve the stored envelope");
    return response.json();
  },
  async challenge(projectId, kind, heldOutEvents) {
    const response = await fetch(`${apiBaseUrl()}/projects/${projectId}/challenges`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, heldOutEvents }) });
    if (!response.ok) throw new Error(((await response.json().catch(() => ({}))) as { message?: string }).message ?? "Challenge could not run");
    return response.json();
  },
  async recordReceipt(projectId, txHash) { const response = await fetch(`${apiBaseUrl()}/projects/${projectId}/publications/receipt`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ txHash }) }); if (!response.ok) throw new Error("Could not persist publication receipt"); },
  async mintAgent(projectId) {
    const response = await fetch(`${apiBaseUrl()}/projects/${projectId}/agents/mint`, { method: "POST" });
    if (!response.ok) throw new Error(((await response.json().catch(() => ({}))) as { message?: string }).message ?? "Could not prepare the Agentic ID mint");
    return response.json();
  },
  async recordAgentReceipt(projectId, txHash, tokenId) {
    const response = await fetch(`${apiBaseUrl()}/projects/${projectId}/agents/receipt`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ txHash, tokenId }) });
    if (!response.ok) throw new Error("Could not persist the Agentic ID receipt");
    return response.json();
  },
};

function apiBaseUrl(): string {
  return import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, "") ?? "";
}
