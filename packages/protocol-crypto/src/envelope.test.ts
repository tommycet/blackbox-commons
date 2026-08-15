import { describe, expect, it } from "vitest";
import { decryptCapsule, encryptCapsule, exportCapsuleKey, generateCapsuleKey, importCapsuleKey } from "./envelope.js";
import { capsuleDigest } from "./digest.js";

describe("capsule envelope", () => {
  it("does not retain plaintext in the stored envelope", async () => {
    const key = await generateCapsuleKey();
    const encrypted = await encryptCapsule('{"controller":"Candlepin-2008"}', key);
    expect(JSON.stringify(encrypted)).not.toContain("Candlepin-2008");
    await expect(decryptCapsule(encrypted, key)).resolves.toContain("Candlepin-2008");
    expect(Buffer.from(encrypted.iv, "base64")).toHaveLength(12);
  });

  it("hashes canonical JSON deterministically", () => {
    expect(capsuleDigest('{"b":2,"a":1}')).toBe(capsuleDigest('{"a":1,"b":2}'));
  });

  it("round-trips an exported client recovery key", async () => {
    const key = await generateCapsuleKey();
    const imported = await importCapsuleKey(await exportCapsuleKey(key));
    const envelope = await encryptCapsule('{"capsule":true}', imported);
    await expect(decryptCapsule(envelope, key)).resolves.toBe('{"capsule":true}');
  });
});
