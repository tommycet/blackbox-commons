export type ApiClient = { createProject(): Promise<{ id: string }> };
export const api: ApiClient = { async createProject() { const response = await fetch("/projects", { method: "POST" }); if (!response.ok) throw new Error("Could not create project"); return response.json(); } };
