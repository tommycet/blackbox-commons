import { expect, it } from "vitest";
import { readProductionConfiguration, verifyFundedSigner, verifyProductionRegistry, ZERO_G_NETWORKS } from "../apps/api/src/production.js";

const environment = {
  NODE_ENV: "production",
  ZERO_G_STORAGE_INDEXER_URL: "https://indexer-storage.0g.ai",
  ZERO_G_EVM_RPC_URL: "https://evmrpc.0g.ai",
  ZERO_G_STORAGE_PRIVATE_KEY: `0x${"11".repeat(32)}`,
  PROTOCOL_CAPSULE_REGISTRY_ADDRESS: "0x0000000000000000000000000000000000001666",
};

it("parses only valid production 0G configuration", () => {
  expect(readProductionConfiguration(environment)).toMatchObject({ registryAddress: environment.PROTOCOL_CAPSULE_REGISTRY_ADDRESS });
  expect(() => readProductionConfiguration({ ...environment, ZERO_G_EVM_RPC_URL: "http://localhost:8545" })).toThrow("HTTPS");
  expect(() => readProductionConfiguration({ ...environment, ZERO_G_STORAGE_PRIVATE_KEY: "not-a-key" })).toThrow("32-byte");
  expect(readProductionConfiguration({ ...environment, BLACKBOX_WEB_ORIGIN: "https://app.example.com" }).webOrigin).toBe("https://app.example.com");
  expect(() => readProductionConfiguration({ ...environment, BLACKBOX_WEB_ORIGIN: "https://app.example.com/path" })).toThrow("must not include a path");
  expect(readProductionConfiguration({ ...environment, ZERO_G_NETWORK: "galileo", ZERO_G_EVM_RPC_URL: "https://evmrpc-testnet.0g.ai", ZERO_G_STORAGE_INDEXER_URL: "https://indexer-storage-testnet-turbo.0g.ai" }).network).toEqual(ZERO_G_NETWORKS.galileo);
  expect(() => readProductionConfiguration({ ...environment, ZERO_G_NETWORK: "unknown" })).toThrow("mainnet or galileo");
});

it("rejects wrong networks and missing registry bytecode", async () => {
  await expect(verifyProductionRegistry({ getNetwork: async () => ({ chainId: 1 }), getCode: async () => "0x1234" }, environment.PROTOCOL_CAPSULE_REGISTRY_ADDRESS)).rejects.toThrow("chain ID 1");
  await expect(verifyProductionRegistry({ getNetwork: async () => ({ chainId: 16661 }), getCode: async () => "0x" }, environment.PROTOCOL_CAPSULE_REGISTRY_ADDRESS)).rejects.toThrow("No deployed contract code");
  await expect(verifyProductionRegistry({ getNetwork: async () => ({ chainId: 16661n }), getCode: async () => "0x6000" }, environment.PROTOCOL_CAPSULE_REGISTRY_ADDRESS)).resolves.toBeUndefined();
  await expect(verifyProductionRegistry({ getNetwork: async () => ({ chainId: 16661 }), getCode: async () => "0x6000" }, environment.PROTOCOL_CAPSULE_REGISTRY_ADDRESS, ZERO_G_NETWORKS.galileo)).rejects.toThrow("expected 16602");
});

it("requires a funded signer for a real Storage upload", async () => {
  await expect(verifyFundedSigner({ getBalance: async () => 0n }, "0x0000000000000000000000000000000000001666")).rejects.toThrow("zero balance");
  await expect(verifyFundedSigner({ getBalance: async () => 1n }, "0x0000000000000000000000000000000000001666")).resolves.toBeUndefined();
});
