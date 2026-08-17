import { describe, expect, it } from "vitest";
import { Interface } from "ethers";
import { ZeroGAgentAdapter } from "./agents.js";

describe("0G agent registry payload", () => {
  const digest = "ab".repeat(32);

  it("builds a mintAgent transaction bound to the capsule digest", async () => {
    const payload = await new ZeroGAgentAdapter("0x0000000000000000000000000000000000007857").buildMintPayload(digest, 1, "0g://sealed-root");
    expect(payload.chainId).toBe(16661);
    expect(payload.to).toBe("0x0000000000000000000000000000000000007857");
    const decoded = new Interface(["function mintAgent(bytes32,uint32,string)"]).decodeFunctionData("mintAgent", payload.data);
    expect(decoded[0]).toBe(`0x${digest}`);
    expect(decoded[1]).toBe(1n);
    expect(decoded[2]).toBe("0g://sealed-root");
  });

  it("builds Galileo mint payloads for the Galileo chain", async () => {
    const payload = await new ZeroGAgentAdapter("0x0000000000000000000000000000000000007857", 16602).buildMintPayload(digest, 2, "0g://testnet-sealed");
    expect(payload.chainId).toBe(16602);
  });

  it("rejects malformed digests and empty sealed blobs", async () => {
    const adapter = new ZeroGAgentAdapter("0x0000000000000000000000000000000000007857");
    await expect(adapter.buildMintPayload("zz", 1, "0g://x")).rejects.toThrow(/SHA-256/);
    await expect(adapter.buildMintPayload(digest, 1, "")).rejects.toThrow(/Sealed key blob/);
  });

  it("builds authorizeUsage payloads for licensing", async () => {
    const payload = await new ZeroGAgentAdapter("0x0000000000000000000000000000000000007857").buildAuthorizeUsagePayload(1, "0x0000000000000000000000000000000000000001", "0x01");
    const decoded = new Interface(["function authorizeUsage(uint256,address,bytes)"]).decodeFunctionData("authorizeUsage", payload.data);
    expect(decoded[0]).toBe(1n);
    expect(decoded[1]).toBe("0x0000000000000000000000000000000000000001");
    expect(decoded[2]).toBe("0x01");
  });

  it("rejects invalid executor addresses", async () => {
    const adapter = new ZeroGAgentAdapter("0x0000000000000000000000000000000000007857");
    await expect(adapter.buildAuthorizeUsagePayload(1, "nope", "0x01")).rejects.toThrow(/address/);
  });
});
