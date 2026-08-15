import { Interface } from "ethers";
import { expect, it } from "vitest";
import { capsuleDigest } from "@blackbox/protocol-crypto";
import { readLiveCapsuleEvidence } from "./verify-live-capsule.js";

const capsule = { schemaVersion: 1 as const, controllerFamily: "Candlepin-2008" as const, states: ["Idle"], transitions: ["t1", "t2", "t3", "t4"].map((id, index) => ({ id, fromState: `s${index}`, eventKey: `tx:${index}`, toState: `s${index + 1}`, evidenceEventIds: [`e${index}`], confidence: 0.9, status: "confirmed" as const, commandHex: `0${index + 1}02` })), safeCommandHexes: ["0102", "0202", "0302", "0402"], heldOutAccuracy: 0.9, unsafeCommandRate: 0, humanConfirmedTransitionCount: 4, signerAddress: "0x0000000000000000000000000000000000000001" };
const registryAddress = "0x0000000000000000000000000000000000001666";
const registryInterface = new Interface(["function getCapsule(bytes32,uint32) view returns (tuple(address publisher,string root,uint32 version,uint16 accuracy,uint16 unsafeRate,uint64 timestamp))"]);

function readerFor(record: { publisher: string; root: string; version: number; accuracy: number; unsafeRate: number; timestamp: number }) {
  return {
    getNetwork: async () => ({ chainId: 16661 }),
    getCode: async () => "0x6000",
    call: async () => registryInterface.encodeFunctionResult("getCapsule", [record]),
  };
}

it("reads and verifies live registry metadata against the capsule digest", async () => {
  const evidence = await readLiveCapsuleEvidence(readerFor({ publisher: registryAddress, root: "0g://encrypted-root", version: 1, accuracy: 9000, unsafeRate: 0, timestamp: 123 }), registryAddress, capsule, 1);
  expect(evidence).toMatchObject({ digest: capsuleDigest(JSON.stringify(capsule)), storageRoot: "0g://encrypted-root", publisher: registryAddress, heldOutAccuracy: 0.9, unsafeCommandRate: 0 });
});

it("rejects live metadata that does not match the capsule", async () => {
  await expect(readLiveCapsuleEvidence(readerFor({ publisher: registryAddress, root: "0g://encrypted-root", version: 1, accuracy: 8000, unsafeRate: 0, timestamp: 123 }), registryAddress, capsule, 1)).rejects.toThrow("accuracy mismatch");
});

it("uses Galileo chain identity when verifying a Galileo record", async () => {
  const galileoReader = { ...readerFor({ publisher: registryAddress, root: "0g://encrypted-root", version: 1, accuracy: 9000, unsafeRate: 0, timestamp: 123 }), getNetwork: async () => ({ chainId: 16602 }) };
  const evidence = await readLiveCapsuleEvidence(galileoReader, registryAddress, capsule, 1, { name: "galileo", chainId: 16602, rpcUrl: "https://evmrpc-testnet.0g.ai", storageIndexerUrl: "https://indexer-storage-testnet-turbo.0g.ai", explorerUrl: "https://chainscan-galileo.0g.ai" });
  expect(evidence.chainId).toBe(16602);
});
