import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { createProductionDependencies } from "./server.js";

it("fails fast when production 0G configuration is incomplete", () => {
  expect(() => createProductionDependencies({ NODE_ENV: "production" })).toThrow("ZERO_G_STORAGE_INDEXER_URL");
});

it("uses configured SQLite persistence outside production", async () => {
  const directory = await mkdtemp(join(tmpdir(), "blackbox-bootstrap-"));
  try {
    const dependencies = createProductionDependencies({ BLACKBOX_SQLITE_PATH: join(directory, "projects.sqlite") });
    expect(dependencies.repository).toBeDefined();
  } finally { await rm(directory, { recursive: true, force: true }); }
});
