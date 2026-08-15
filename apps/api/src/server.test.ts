import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { buildApp, createProductionDependencies } from "./server.js";

it("fails fast when production 0G configuration is incomplete", () => {
  expect(() => createProductionDependencies({ NODE_ENV: "production" })).toThrow("ZERO_G_STORAGE_INDEXER_URL");
});

it("uses configured SQLite persistence outside production", async () => {
  const directory = await mkdtemp(join(tmpdir(), "blackbox-bootstrap-"));
  try {
    const dependencies = createProductionDependencies({ BLACKBOX_SQLITE_PATH: join(directory, "projects.sqlite") });
    expect(dependencies.repository).toBeDefined();
    dependencies.repository?.close();
  } finally { await rm(directory, { recursive: true, force: true }); }
});

it("serves deterministic Candlepin training and held-out fixtures", async () => {
  const app = buildApp();
  const response = await app.inject({ method: "GET", url: "/controller/fixtures" });
  expect(response.statusCode).toBe(200);
  const body = response.json() as { controllerFamily: string; training: Array<{ scenario: string; events: unknown[] }>; heldOut: Array<{ scenario: string; events: unknown[] }> };
  expect(body.controllerFamily).toBe("Candlepin-2008");
  expect(body.training.map((session) => session.scenario)).toEqual(["strike", "spare", "faultRecovery"]);
  expect(body.heldOut.map((session) => session.scenario)).toEqual(["foul", "droppedPacket"]);
  expect(body.training.every((session) => session.events.length > 0)).toBe(true);
  expect(body.heldOut.every((session) => session.events.length > 0)).toBe(true);
  await app.close();
});

it("allows only the configured browser origin to call the API", async () => {
  const app = buildApp({ corsOrigin: "https://app.example.com" });
  const response = await app.inject({ method: "OPTIONS", url: "/projects", headers: { origin: "https://app.example.com", "access-control-request-method": "POST" } });
  expect(response.headers["access-control-allow-origin"]).toBe("https://app.example.com");
  const rejected = await app.inject({ method: "OPTIONS", url: "/projects", headers: { origin: "https://unexpected.example.com", "access-control-request-method": "POST" } });
  expect(rejected.headers["access-control-allow-origin"]).toBeUndefined();
  await app.close();
});
