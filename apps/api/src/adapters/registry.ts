import { Interface } from "ethers";
import type { ProtocolCapsule } from "@blackbox/protocol-core";

const registryAbi = ["function publishCapsule(bytes32 capsuleHash,string storageRoot,uint32 version,uint16 heldOutAccuracyBps,uint16 unsafeCommandRateBps)"];

export interface PublishPayload {
  chainId: number;
  to: string;
  data: string;
  value: "0x0";
}

export interface RegistryAdapter {
  buildPublishPayload(capsule: ProtocolCapsule, capsuleDigest: string, storageRoot: string, version?: number): Promise<PublishPayload>;
}

export class ZeroGRegistryAdapter implements RegistryAdapter {
  private readonly encoder = new Interface(registryAbi);

  constructor(private readonly registryAddress: string, private readonly chainId = 16661, private readonly explorerUrl = "https://chainscan.0g.ai") {
    if (!/^0x[0-9a-fA-F]{40}$/.test(registryAddress)) throw new Error("Invalid registry address");
  }

  async buildPublishPayload(capsule: ProtocolCapsule, capsuleDigest: string, storageRoot: string, version = 1): Promise<PublishPayload> {
    if (!storageRoot) throw new Error("Storage root is required");
    if (!/^[0-9a-f]{64}$/i.test(capsuleDigest)) throw new Error("Capsule digest must be a SHA-256 hex digest");
    return {
      chainId: this.chainId,
      to: this.registryAddress,
      data: this.encoder.encodeFunctionData("publishCapsule", [`0x${capsuleDigest}`, storageRoot, version, Math.round(capsule.heldOutAccuracy * 10_000), Math.round(capsule.unsafeCommandRate * 10_000)]),
      value: "0x0",
    };
  }
}

export function chainscanUrl(txHash: string, explorerUrl = "https://chainscan.0g.ai"): string {
  return `${explorerUrl}/tx/${txHash}`;
}
