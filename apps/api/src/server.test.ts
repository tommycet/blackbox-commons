import { expect, it } from "vitest";
import { createProductionDependencies } from "./server.js";

it("fails fast when production 0G configuration is incomplete", () => {
  expect(() => createProductionDependencies({ NODE_ENV: "production" })).toThrow("ZERO_G_STORAGE_INDEXER_URL");
});
