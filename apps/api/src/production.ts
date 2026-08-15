import { isAddress, isHexString } from "ethers";

export const ZERO_G_MAINNET_CHAIN_ID = 16661;
export const ZERO_G_GALILEO_CHAIN_ID = 16602;

export type ZeroGNetworkName = "mainnet" | "galileo";

export interface ZeroGNetworkProfile {
  name: ZeroGNetworkName;
  chainId: number;
  rpcUrl: string;
  storageIndexerUrl: string;
  explorerUrl: string;
}

export const ZERO_G_NETWORKS: Record<ZeroGNetworkName, ZeroGNetworkProfile> = {
  mainnet: {
    name: "mainnet",
    chainId: ZERO_G_MAINNET_CHAIN_ID,
    rpcUrl: "https://evmrpc.0g.ai",
    storageIndexerUrl: "https://indexer-storage-turbo.0g.ai",
    explorerUrl: "https://chainscan.0g.ai",
  },
  galileo: {
    name: "galileo",
    chainId: ZERO_G_GALILEO_CHAIN_ID,
    rpcUrl: "https://evmrpc-testnet.0g.ai",
    storageIndexerUrl: "https://indexer-storage-testnet-turbo.0g.ai",
    explorerUrl: "https://chainscan-galileo.0g.ai",
  },
};

export interface ProductionConfiguration {
  network: ZeroGNetworkProfile;
  storageIndexerUrl: string;
  evmRpcUrl: string;
  storagePrivateKey: string;
  registryAddress: string;
  webOrigin?: string;
}

export interface PublicRegistryConfiguration {
  network: ZeroGNetworkProfile;
  evmRpcUrl: string;
  registryAddress: string;
}

export interface RpcPreflightClient {
  getNetwork(): Promise<{ chainId: bigint | number }>;
  getCode(address: string): Promise<string>;
}

export interface SignerBalanceClient {
  getBalance(address: string): Promise<bigint>;
}

const required = ["ZERO_G_STORAGE_INDEXER_URL", "ZERO_G_EVM_RPC_URL", "ZERO_G_STORAGE_PRIVATE_KEY", "PROTOCOL_CAPSULE_REGISTRY_ADDRESS"] as const;

export function readProductionConfiguration(environment: NodeJS.ProcessEnv): ProductionConfiguration {
  for (const name of required) {
    if (!environment[name]) throw new Error(`Missing required production configuration: ${name}`);
  }
  const storageIndexerUrl = validateHttpsUrl("ZERO_G_STORAGE_INDEXER_URL", environment.ZERO_G_STORAGE_INDEXER_URL!);
  const { evmRpcUrl, registryAddress } = readPublicRegistryConfiguration(environment);
  const storagePrivateKey = environment.ZERO_G_STORAGE_PRIVATE_KEY!;
  if (!isHexString(storagePrivateKey, 32)) throw new Error("ZERO_G_STORAGE_PRIVATE_KEY must be a 32-byte hex private key");
  return { network: readZeroGNetwork(environment), storageIndexerUrl, evmRpcUrl, storagePrivateKey, registryAddress, webOrigin: readOptionalWebOrigin(environment) };
}

export function readPublicRegistryConfiguration(environment: NodeJS.ProcessEnv): PublicRegistryConfiguration {
  for (const name of ["ZERO_G_EVM_RPC_URL", "PROTOCOL_CAPSULE_REGISTRY_ADDRESS"] as const) {
    if (!environment[name]) throw new Error(`Missing required registry configuration: ${name}`);
  }
  const evmRpcUrl = validateHttpsUrl("ZERO_G_EVM_RPC_URL", environment.ZERO_G_EVM_RPC_URL!);
  const registryAddress = environment.PROTOCOL_CAPSULE_REGISTRY_ADDRESS!;
  if (!isAddress(registryAddress)) throw new Error("PROTOCOL_CAPSULE_REGISTRY_ADDRESS must be a valid EVM address");
  return { network: readZeroGNetwork(environment), evmRpcUrl, registryAddress };
}

export function readZeroGNetwork(environment: NodeJS.ProcessEnv): ZeroGNetworkProfile {
  const value = environment.ZERO_G_NETWORK ?? "mainnet";
  if (value !== "mainnet" && value !== "galileo") throw new Error("ZERO_G_NETWORK must be either mainnet or galileo");
  return ZERO_G_NETWORKS[value];
}

export async function verifyProductionRegistry(client: RpcPreflightClient, registryAddress: string, expectedNetwork = ZERO_G_NETWORKS.mainnet): Promise<void> {
  const actualNetwork = await client.getNetwork();
  if (Number(actualNetwork.chainId) !== expectedNetwork.chainId) throw new Error(`Configured RPC returned chain ID ${actualNetwork.chainId}; expected ${expectedNetwork.chainId} for ${expectedNetwork.name}`);
  const bytecode = await client.getCode(registryAddress);
  if (!bytecode || bytecode === "0x") throw new Error(`No deployed contract code found at ${registryAddress}`);
}

export async function verifyFundedSigner(client: SignerBalanceClient, signerAddress: string): Promise<void> {
  if ((await client.getBalance(signerAddress)) === 0n) throw new Error(`0G Storage signer ${signerAddress} has zero balance`);
}

function validateHttpsUrl(name: string, value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} must be a valid HTTPS URL`);
  }
  if (url.protocol !== "https:") throw new Error(`${name} must use HTTPS`);
  return url.toString();
}

function readOptionalWebOrigin(environment: NodeJS.ProcessEnv): string | undefined {
  const value = environment.BLACKBOX_WEB_ORIGIN;
  if (!value) return undefined;
  const origin = validateHttpsUrl("BLACKBOX_WEB_ORIGIN", value);
  if (new URL(origin).origin !== value.replace(/\/$/, "")) throw new Error("BLACKBOX_WEB_ORIGIN must not include a path");
  return origin.replace(/\/$/, "");
}
