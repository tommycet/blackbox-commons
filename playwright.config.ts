import { defineConfig } from "@playwright/test";

const registryAddress = process.env.PROTOCOL_CAPSULE_REGISTRY_ADDRESS ?? "0x0000000000000000000000000000000000001666";
const agentRegistryAddress = process.env.CAPSULE_AGENT_REGISTRY_ADDRESS ?? "0x0000000000000000000000000000000000007857";

export default defineConfig({
  testDir: "./tests/e2e",
  use: { baseURL: "http://127.0.0.1:4173" },
  webServer: [
    {
      command: "pnpm --filter @blackbox/api dev",
      url: "http://127.0.0.1:3000/health",
      reuseExistingServer: false,
      env: { PROTOCOL_CAPSULE_REGISTRY_ADDRESS: registryAddress, CAPSULE_AGENT_REGISTRY_ADDRESS: agentRegistryAddress },
    },
    { command: "pnpm --filter @blackbox/web dev --host 127.0.0.1 --port 4173", url: "http://127.0.0.1:4173", reuseExistingServer: false },
  ],
});
