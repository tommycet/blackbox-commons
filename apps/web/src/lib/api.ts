export type ApiClient = {
  createProject(): Promise<{ id: string }>;
  importTrace(projectId: string, events: unknown[]): Promise<void>;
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
};

function apiBaseUrl(): string {
  return import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, "") ?? "";
}
