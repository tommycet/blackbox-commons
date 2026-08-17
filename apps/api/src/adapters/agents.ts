import { Interface } from "ethers";

const agentAbi = [
  "function mintAgent(bytes32 capsuleHash,uint32 version,string sealedKeyBlob)",
  "function authorizeUsage(uint256 tokenId,address executor,bytes permissions)",
  "function attestationDigest(uint256 tokenId,bytes32 sealedKeyHash,address recipient) view returns (bytes32)",
];

export interface AgentPayload {
  chainId: number;
  to: string;
  data: string;
  value: "0x0";
}

export interface AgentAdapter {
  buildMintPayload(capsuleDigest: string, version: number, sealedKeyBlob: string): Promise<AgentPayload>;
  buildAuthorizeUsagePayload(tokenId: number, executor: string, permissions: string): Promise<AgentPayload>;
}

export class ZeroGAgentAdapter implements AgentAdapter {
  private readonly encoder = new Interface(agentAbi);

  constructor(private readonly agentRegistryAddress: string, private readonly chainId = 16661) {
    if (!/^0x[0-9a-fA-F]{40}$/.test(agentRegistryAddress)) throw new Error("Invalid agent registry address");
  }

  async buildMintPayload(capsuleDigest: string, version: number, sealedKeyBlob: string): Promise<AgentPayload> {
    if (!/^[0-9a-f]{64}$/i.test(capsuleDigest)) throw new Error("Capsule digest must be a SHA-256 hex digest");
    if (!sealedKeyBlob) throw new Error("Sealed key blob is required");
    return {
      chainId: this.chainId,
      to: this.agentRegistryAddress,
      data: this.encoder.encodeFunctionData("mintAgent", [`0x${capsuleDigest}`, version, sealedKeyBlob]),
      value: "0x0",
    };
  }

  async buildAuthorizeUsagePayload(tokenId: number, executor: string, permissions: string): Promise<AgentPayload> {
    if (!Number.isInteger(tokenId) || tokenId < 1) throw new Error("Token ID must be a positive integer");
    if (!/^0x[0-9a-fA-F]{40}$/.test(executor)) throw new Error("Executor must be an address");
    return {
      chainId: this.chainId,
      to: this.agentRegistryAddress,
      data: this.encoder.encodeFunctionData("authorizeUsage", [tokenId, executor, permissions]),
      value: "0x0",
    };
  }
}
