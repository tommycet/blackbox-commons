export type ApiClient = {
  createProject(): Promise<{ id: string }>;
  importTrace(projectId: string, events: unknown[]): Promise<void>;
  preparePublication(projectId: string): Promise<{ capsule: unknown; digest: string }>;
  publishEnvelope(projectId: string, capsule: unknown, envelope: unknown): Promise<{ storageRoot: string; digest: string; transaction?: { chainId: number; to: string; data: string; value?: string } }>;
  recordReceipt(projectId: string, txHash: string): Promise<void>;
  runProbe(projectId: string, commandHex: string): Promise<{ commandHex: string }>;
  infer(projectId: string): Promise<{ transitions: unknown[] }>;
  review(projectId: string, transitionId: string, action: "approve" | "reject"): Promise<{ status: string }>;
  evaluate(projectId: string, heldOutEvents: unknown[]): Promise<{ heldOutAccuracy: number; unsafeCommandRate: number }>;
};

export const api: ApiClient = {
  async createProject() {
    const response = await fetch(`${apiBaseUrl()}/projects`, { method: "POST" });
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
  async recordReceipt(projectId, txHash) { const response = await fetch(`${apiBaseUrl()}/projects/${projectId}/publications/receipt`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ txHash }) }); if (!response.ok) throw new Error("Could not persist publication receipt"); },
};

function apiBaseUrl(): string {
  return import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, "") ?? "";
}
