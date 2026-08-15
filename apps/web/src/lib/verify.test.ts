import { expect, it } from "vitest";
import { buildChecks, decodeCapsuleRecord, encodeGetCapsuleCall, verifyPassportOnchain } from "./verify";

const LIVE_GALILEO_RESULT = "0x000000000000000000000000000000000000000000000000000000000000002000000000000000000000000062145d5d28a9838cbe8384b6324b9cc7ac3d948e00000000000000000000000000000000000000000000000000000000000000c0000000000000000000000000000000000000000000000000000000000000000100000000000000000000000000000000000000000000000000000000000027100000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000006a808ad40000000000000000000000000000000000000000000000000000000000000042307837626261343361633634353132306330613764656138323334663461303932646133653463646339336163643932623161353062333631616434616630623864000000000000000000000000000000000000000000000000000000000000";

const passport = {
  chainId: 16602,
  registryAddress: "0x024a526c3bDb22219545589d20ed343435EF22e6",
  capsuleDigest: "0d2c047adde9ab3585cc4f28a91f72da1b28cc1fa45b6afb14eb5a7e36218418",
  storageRoot: "0x7bba43ac645120c0a7dea8234f4a092da3e4cdc93acd92b1a50b361ad4af0b8d",
  version: 1,
  heldOutAccuracy: 1,
  unsafeCommandRate: 0,
};

function rpcResponder(result: string) {
  return async () => new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result }), { status: 200, headers: { "Content-Type": "application/json" } });
}

it("encodes the real getCapsule selector and arguments", () => {
  const data = encodeGetCapsuleCall(passport.capsuleDigest, 1);
  expect(data.slice(0, 10)).toBe("0x26996ee6");
  expect(data).toContain(passport.capsuleDigest);
  expect(data).toHaveLength(10 + 128);
  expect(() => encodeGetCapsuleCall("not-a-digest", 1)).toThrow("32-byte");
});

it("decodes the live Galileo registry response", () => {
  const record = decodeCapsuleRecord(LIVE_GALILEO_RESULT);
  expect(record).toEqual({
    publisher: "0x62145d5d28a9838cbe8384b6324b9cc7ac3d948e",
    storageRoot: passport.storageRoot,
    version: 1,
    heldOutAccuracyBps: 10000,
    unsafeCommandRateBps: 0,
    timestamp: 1786809044,
  });
});

it("treats an unpublished digest as unverified rather than valid", () => {
  expect(decodeCapsuleRecord(`0x${"00".repeat(320)}`)).toBeUndefined();
  expect(decodeCapsuleRecord("0x")).toBeUndefined();
});

it("verifies a passport against the live registry payload", async () => {
  const report = await verifyPassportOnchain(passport, rpcResponder(LIVE_GALILEO_RESULT) as unknown as typeof fetch);
  expect(report.verified).toBe(true);
  expect(report.checks).toHaveLength(6);
  expect(report.record?.publisher).toBe("0x62145d5d28a9838cbe8384b6324b9cc7ac3d948e");
});

it("fails when a tampered passport claims a different storage root", async () => {
  const tampered = { ...passport, storageRoot: "0x" + "de".repeat(32) };
  const report = await verifyPassportOnchain(tampered, rpcResponder(LIVE_GALILEO_RESULT) as unknown as typeof fetch);
  expect(report.verified).toBe(false);
  expect(report.checks.find((check) => check.label === "Encrypted Storage root")?.passed).toBe(false);
});

it("fails when a tampered passport inflates its accuracy", async () => {
  const report = await verifyPassportOnchain({ ...passport, heldOutAccuracy: 0.5 }, rpcResponder(LIVE_GALILEO_RESULT) as unknown as typeof fetch);
  expect(report.verified).toBe(false);
  expect(report.checks.find((check) => check.label === "Held-out accuracy")?.passed).toBe(false);
});

it("reports not-found when the registry has no record for the digest", async () => {
  const report = await verifyPassportOnchain(passport, rpcResponder("0x") as unknown as typeof fetch);
  expect(report.verified).toBe(false);
  expect(report.checks[0].actual).toBe("not found");
});

it("surfaces RPC errors instead of claiming verification", async () => {
  const failing = async () => new Response(JSON.stringify({ error: { message: "execution reverted" } }), { status: 200 });
  await expect(verifyPassportOnchain(passport, failing as unknown as typeof fetch)).rejects.toThrow("execution reverted");
});

it("enforces the registry gates independently of claimed metrics", () => {
  const checks = buildChecks({ storageRoot: "r", version: 1, heldOutAccuracy: 0.7, unsafeCommandRate: 0.1 }, { publisher: "0x1", storageRoot: "r", version: 1, heldOutAccuracyBps: 7000, unsafeCommandRateBps: 1000, timestamp: 0 });
  expect(checks.find((check) => check.label === "Registry accuracy gate")?.passed).toBe(false);
  expect(checks.find((check) => check.label === "Registry unsafe gate")?.passed).toBe(false);
});
