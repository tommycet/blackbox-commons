import { Interface, keccak256, toUtf8Bytes } from "ethers";
import type { ProtocolCapsule } from "@blackbox/protocol-core";

export const ZERO_G_MAINNET_CHAIN_ID = 16661;
const registryAbi = ["function publishCapsule(bytes32 capsuleHash,string storageRoot,uint32 version,uint16 heldOutAccuracyBps,uint16 unsafeCommandRateBps)"];

export interface PublishPayload {
  chainId: number;
  to: string;
  data: string;
  value: "0x0";
}

export interface RegistryAdapter {
  buildPublishPayload(capsule: ProtocolCapsule, storageRoot: string, version?: number): Promise<PublishPayload>;
}

export class ZeroGRegistryAdapter implements RegistryAdapter {
  private readonly encoder = new Interface(registryAbi);

  constructor(private readonly registryAddress: string) {
    if (!/^0x[0-9a-fA-F]{40}$/.test(registryAddress)) throw new Error("Invalid registry address");
  }

  async buildPublishPayload(capsule: ProtocolCapsule, storageRoot: string, version = 1): Promise<PublishPayload> {
    if (!storageRoot) throw new Error("Storage root is required");
    const capsuleHash = keccak256(toUtf8Bytes(JSON.stringify(capsule)));
    return {
      chainId: ZERO_G_MAINNET_CHAIN_ID,
      to: this.registryAddress,
      data: this.encoder.encodeFunctionData("publishCapsule", [capsuleHash, storageRoot, version, Math.round(capsule.heldOutAccuracy * 10_000), Math.round(capsule.unsafeCommandRate * 10_000)]),
      value: "0x0",
    };
  }
}

export function chainscanUrl(txHash: string): string {
  return `https://chainscan.0g.ai/tx/${txHash}`;
}
