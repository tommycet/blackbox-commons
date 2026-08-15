import { describe, expect, it } from "vitest";
import { buildApp } from "../server.js";

describe("publication route", () => {
  it("returns 409 when quality gates are unmet", async () => {
    const app = buildApp();
    const response = await app.inject({ method: "POST", url: "/projects/p1/publications" });
    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({ code: "PROTOCOL_NOT_PUBLISHABLE" });
    await app.close();
  });

  it("creates and imports a project", async () => {
    const app = buildApp();
    const created = await app.inject({ method: "POST", url: "/projects" });
    const project = created.json() as { id: string };
    const imported = await app.inject({ method: "POST", url: `/projects/${project.id}/traces/import`, payload: { events: [] } });
    expect(created.statusCode).toBe(201);
    expect(imported.statusCode).toBe(200);
    await app.close();
  });
});
