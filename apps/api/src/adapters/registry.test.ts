import { describe, expect, it } from "vitest";
import { Interface } from "ethers";
import { ZeroGRegistryAdapter } from "./registry.js";
const capsule = { schemaVersion: 1 as const, controllerFamily: "Candlepin-2008" as const, states: ["Idle"], transitions: [], safeCommandHexes: [], heldOutAccuracy: 0.9, unsafeCommandRate: 0, humanConfirmedTransitionCount: 4, signerAddress: "0x0000000000000000000000000000000000000001" };
describe("0G registry payload", () => {
  it("builds a transaction for 0G mainnet using the canonical SHA-256 capsule digest", async () => {
    const digest = "ab".repeat(32);
    const payload = await new ZeroGRegistryAdapter("0x0000000000000000000000000000000000001666").buildPublishPayload(capsule, digest, "0g://root");
    expect(payload.chainId).toBe(16661);
    expect(payload.to).toMatch(/^0x/);
    expect(payload.data).toMatch(/^0x/);
    const decoded = new Interface(["function publishCapsule(bytes32,string,uint32,uint16,uint16)"]).decodeFunctionData("publishCapsule", payload.data);
    expect(decoded[0]).toBe(`0x${digest}`);
  });

  it("builds Galileo transactions only for the Galileo chain", async () => {
    const payload = await new ZeroGRegistryAdapter("0x0000000000000000000000000000000000001666", 16602, "https://chainscan-galileo.0g.ai").buildPublishPayload(capsule, "ab".repeat(32), "0g://testnet-root");
    expect(payload.chainId).toBe(16602);
  });
});
