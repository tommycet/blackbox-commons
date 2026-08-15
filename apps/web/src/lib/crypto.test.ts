import { expect, it } from "vitest";
import { decryptCapsuleClient, encryptCapsuleClient } from "./crypto";

const capsule = { schemaVersion: 1, controllerFamily: "Candlepin-2008", safeCommandHexes: ["2102000023"], heldOutAccuracy: 1 };

it("round-trips a capsule and confirms the digest matches the onchain anchor", async () => {
  const { envelope, recoveryKeyJwk } = await encryptCapsuleClient(capsule);
  const recovered = await decryptCapsuleClient(envelope, recoveryKeyJwk, envelope.digest);
  expect(recovered.capsule).toEqual(capsule);
  expect(recovered.recomputedDigest).toBe(envelope.digest);
  expect(recovered.digestMatchesAnchor).toBe(true);
});

it("reports a digest mismatch when the anchor differs from the recovered plaintext", async () => {
  const { envelope, recoveryKeyJwk } = await encryptCapsuleClient(capsule);
  const recovered = await decryptCapsuleClient(envelope, recoveryKeyJwk, "ab".repeat(32));
  expect(recovered.digestMatchesAnchor).toBe(false);
  expect(recovered.recomputedDigest).toBe(envelope.digest);
});

it("refuses to decrypt with a foreign recovery key", async () => {
  const { envelope } = await encryptCapsuleClient(capsule);
  const foreign = await encryptCapsuleClient({ other: true });
  await expect(decryptCapsuleClient(envelope, foreign.recoveryKeyJwk, envelope.digest)).rejects.toThrow("recovery key does not match");
});

it("refuses to decrypt a tampered ciphertext", async () => {
  const { envelope, recoveryKeyJwk } = await encryptCapsuleClient(capsule);
  const flipped = atob(envelope.ciphertext).split("");
  flipped[0] = String.fromCharCode(flipped[0].charCodeAt(0) ^ 0xff);
  const tampered = { ...envelope, ciphertext: btoa(flipped.join("")) };
  await expect(decryptCapsuleClient(tampered, recoveryKeyJwk, envelope.digest)).rejects.toThrow("Decryption failed");
});
