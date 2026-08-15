import { expect, test } from "@playwright/test";

const LIVE_GALILEO = {
  chainId: 16602,
  registryAddress: "0x024a526c3bDb22219545589d20ed343435EF22e6",
  capsuleDigest: "0d2c047adde9ab3585cc4f28a91f72da1b28cc1fa45b6afb14eb5a7e36218418",
  storageRoot: "0x7bba43ac645120c0a7dea8234f4a092da3e4cdc93acd92b1a50b361ad4af0b8d",
  version: 1,
  heldOutAccuracy: 1,
  unsafeCommandRate: 0,
};

// These tests call the real 0G Galileo RPC from inside the browser using the
// application's own shipped verification module. They fail if the published
// capsule ever stops matching its onchain record.
test.describe("live 0G registry verification", () => {
  test("verifies the published capsule against the live Galileo registry", async ({ page }) => {
    await page.goto("/");
    const result = await page.evaluate(async (passport) => {
      const { verifyPassportOnchain } = await import("/src/lib/verify.ts");
      const report = await verifyPassportOnchain(passport);
      return { verified: report.verified, rpcUrl: report.rpcUrl, publisher: report.record?.publisher, failing: report.checks.filter((check) => !check.passed).map((check) => check.label) };
    }, LIVE_GALILEO);
    expect(result.rpcUrl).toBe("https://evmrpc-testnet.0g.ai");
    expect(result.publisher?.toLowerCase()).toBe("0x62145d5d28a9838cbe8384b6324b9cc7ac3d948e");
    expect(result.failing).toEqual([]);
    expect(result.verified).toBe(true);
  });

  test("rejects a tampered storage root, inflated accuracy, and unknown digest", async ({ page }) => {
    await page.goto("/");
    const results = await page.evaluate(async (passport) => {
      const { verifyPassportOnchain } = await import("/src/lib/verify.ts");
      const variants = {
        tamperedRoot: { ...passport, storageRoot: `0x${"de".repeat(32)}` },
        inflatedAccuracy: { ...passport, heldOutAccuracy: 0.85 },
        unknownDigest: { ...passport, capsuleDigest: "ab".repeat(32) },
      };
      const output: Record<string, { verified: boolean; failing: string[] }> = {};
      for (const [name, variant] of Object.entries(variants)) {
        const report = await verifyPassportOnchain(variant);
        output[name] = { verified: report.verified, failing: report.checks.filter((check) => !check.passed).map((check) => check.label) };
      }
      return output;
    }, LIVE_GALILEO);
    expect(results.tamperedRoot.verified).toBe(false);
    expect(results.tamperedRoot.failing).toContain("Encrypted Storage root");
    expect(results.inflatedAccuracy.verified).toBe(false);
    expect(results.inflatedAccuracy.failing).toContain("Held-out accuracy");
    expect(results.unknownDigest.verified).toBe(false);
    expect(results.unknownDigest.failing).toContain("Registry record");
  });
});
