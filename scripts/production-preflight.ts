import { JsonRpcProvider } from "ethers";
import { Wallet } from "ethers";
import { readProductionConfiguration, verifyFundedSigner, verifyProductionRegistry } from "../apps/api/src/production.js";

async function main(): Promise<void> {
  const configuration = readProductionConfiguration(process.env);
  const provider = new JsonRpcProvider(configuration.evmRpcUrl);
  try {
    await verifyProductionRegistry(provider, configuration.registryAddress, configuration.network);
    await verifyFundedSigner(provider, new Wallet(configuration.storagePrivateKey).address);
    console.log(`0G ${configuration.network.name} preflight passed for registry ${configuration.registryAddress} on chain ${configuration.network.chainId}`);
  } finally {
    provider.destroy();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
