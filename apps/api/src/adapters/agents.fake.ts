import type { AgentAdapter, AgentPayload } from "./agents.js";

export class FakeAgentAdapter implements AgentAdapter {
  constructor(private readonly to = "0x0000000000000000000000000000000000007857") {}
  async buildMintPayload(_capsuleDigest: string, _version: number, _sealedKeyBlob: string): Promise<AgentPayload> {
    return { chainId: 16661, to: this.to, data: "0xfakeagent", value: "0x0" };
  }
  async buildAuthorizeUsagePayload(_tokenId: number, _executor: string, _permissions: string): Promise<AgentPayload> {
    return { chainId: 16661, to: this.to, data: "0xfakeusage", value: "0x0" };
  }
}
