import { Interface, JsonRpcProvider, isAddress } from "ethers";
import { readFile } from "node:fs/promises";
import { capsuleDigest } from "@blackbox/protocol-crypto";
import { verifyCapsule, type RegistryMetadata } from "./verify-capsule.js";
import { readPublicRegistryConfiguration, verifyProductionRegistry } from "../apps/api/src/production.js";
import type { ZeroGNetworkProfile } from "../apps/api/src/production.js";
import type { ProtocolCapsule } from "@blackbox/protocol-core";

const registryInterface = new Interface([
  "function getCapsule(bytes32 capsuleHash,uint32 version) view returns (tuple(address publisher,string root,uint32 version,uint16 accuracy,uint16 unsafeRate,uint64 timestamp))",
]);

export interface LiveCapsuleReader {
  getNetwork(): Promise<{ chainId: bigint | number }>;
  getCode(address: string): Promise<string>;
  call(request: { to: string; data: string }): Promise<string>;
}

export interface LiveCapsuleEvidence extends RegistryMetadata {
  publisher: string;
  timestamp: number;
  registryAddress: string;
  chainId: number;
}

export async function readLiveCapsuleEvidence(reader: LiveCapsuleReader, registryAddress: string, capsule: ProtocolCapsule, version: number, network: ZeroGNetworkProfile = { name: "mainnet", chainId: 16661, rpcUrl: "https://evmrpc.0g.ai", storageIndexerUrl: "https://indexer-storage-turbo.0g.ai", explorerUrl: "https://chainscan.0g.ai" }): Promise<LiveCapsuleEvidence> {
  if (!isAddress(registryAddress)) throw new Error("Registry address must be a valid EVM address");
  await verifyProductionRegistry(reader, registryAddress, network);
  const digest = capsuleDigest(JSON.stringify(capsule));
  const encoded = await reader.call({ to: registryAddress, data: registryInterface.encodeFunctionData("getCapsule", [`0x${digest}`, version]) });
  const [record] = registryInterface.decodeFunctionResult("getCapsule", encoded) as unknown as [{ publisher: string; root: string; version: bigint; accuracy: bigint; unsafeRate: bigint; timestamp: bigint }];
  if (!record || record.publisher === "0x0000000000000000000000000000000000000000") throw new Error(`No on-chain capsule found for digest ${digest} version ${version}`);
  const evidence: LiveCapsuleEvidence = {
    digest,
    storageRoot: record.root,
    version: Number(record.version),
    heldOutAccuracy: Number(record.accuracy) / 10_000,
    unsafeCommandRate: Number(record.unsafeRate) / 10_000,
    publisher: record.publisher,
    timestamp: Number(record.timestamp),
    registryAddress,
    chainId: network.chainId,
  };
  await verifyCapsule(capsule, evidence);
  return evidence;
}

async function main(): Promise<void> {
  const capsulePath = argument("--capsule");
  const version = Number(optionalArgument("--version") ?? "1");
  if (!Number.isInteger(version) || version < 1) throw new Error("--version must be a positive integer");
  const parsed = JSON.parse(await readFile(capsulePath, "utf8")) as { capsule?: ProtocolCapsule } | ProtocolCapsule;
  const capsule = "capsule" in parsed ? parsed.capsule : parsed;
  if (!capsule) throw new Error("Capsule JSON must contain a capsule object");
  const configuration = readPublicRegistryConfiguration(process.env);
  const provider = new JsonRpcProvider(configuration.evmRpcUrl);
  try {
    const evidence = await readLiveCapsuleEvidence(provider, configuration.registryAddress, capsule, version, configuration.network);
    console.log(JSON.stringify({ ...evidence, explorerUrl: `${configuration.network.explorerUrl}/address/${evidence.registryAddress}` }, null, 2));
  } finally {
    provider.destroy();
  }
}

function argument(name: string): string {
  const index = process.argv.indexOf(name);
  const value = index >= 0 ? process.argv[index + 1] : undefined;
  if (!value || value.startsWith("--")) throw new Error(`Usage: tsx scripts/verify-live-capsule.ts --capsule <path> [--version <number>]`);
  return value;
}

function optionalArgument(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  if (index === -1) return undefined;
  const value = process.argv[index + 1];
  if (!value || value.startsWith("--")) throw new Error(`${name} requires a value`);
  return value;
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
