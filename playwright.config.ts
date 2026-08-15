import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  use: { baseURL: "http://127.0.0.1:4173" },
  webServer: [
    { command: "pnpm --filter @blackbox/api start", url: "http://127.0.0.1:3000/health", reuseExistingServer: true },
    { command: "pnpm --filter @blackbox/web dev --host 127.0.0.1 --port 4173", url: "http://127.0.0.1:4173", reuseExistingServer: true },
  ],
});
