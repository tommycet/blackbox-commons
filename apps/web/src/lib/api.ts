export type ApiClient = {
  createProject(): Promise<{ id: string }>;
  importTrace(projectId: string, events: unknown[]): Promise<void>;
  preparePublication(projectId: string): Promise<{ capsule: unknown; digest: string }>;
  publishEnvelope(projectId: string, capsule: unknown, envelope: unknown): Promise<{ storageRoot: string; transaction?: { chainId: number } }>;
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
};

function apiBaseUrl(): string {
  return import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, "") ?? "";
}
