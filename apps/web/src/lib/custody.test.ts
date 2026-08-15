import { expect, it } from "vitest";
import { combineRecoveryKey, decodeJwkSecret, encodeJwkSecret, splitRecoveryKey } from "./custody";
import { decryptCapsuleClient, encryptCapsuleClient } from "./crypto";

const secret = () => Uint8Array.from({ length: 48 }, (_unused, index) => (index * 7 + 11) & 0xff);

it("reconstructs the secret from any threshold subset of shares", () => {
  const original = secret();
  const shares = splitRecoveryKey(original, 5, 3);
  expect(shares).toHaveLength(5);
  const subsets = [[0, 1, 2], [1, 3, 4], [0, 2, 4], [2, 3, 4]];
  for (const subset of subsets) {
    expect(combineRecoveryKey(subset.map((index) => shares[index]))).toEqual(original);
  }
});

it("refuses to reconstruct below the threshold", () => {
  const shares = splitRecoveryKey(secret(), 5, 3);
  expect(() => combineRecoveryKey(shares.slice(0, 2))).toThrow("needs 3 shares");
  expect(() => combineRecoveryKey([shares[0]])).toThrow("needs 3 shares");
});

it("leaks nothing recognisable in a single share", () => {
  const original = secret();
  const shares = splitRecoveryKey(original, 3, 2);
  for (const share of shares) {
    const payload = Uint8Array.from(atob(share.payload), (character) => character.charCodeAt(0));
    expect(payload).toHaveLength(original.length);
    expect(payload).not.toEqual(original);
  }
});

it("rejects a threshold of one so no lone holder can recover", () => {
  expect(() => splitRecoveryKey(secret(), 3, 1)).toThrow("at least 2");
  expect(() => splitRecoveryKey(secret(), 2, 3)).toThrow("fewer than the threshold");
});

it("rejects duplicate and mismatched shares", () => {
  const shares = splitRecoveryKey(secret(), 4, 2);
  expect(() => combineRecoveryKey([shares[0], shares[0]])).toThrow("Duplicate share");
  const foreign = splitRecoveryKey(secret(), 4, 3);
  expect(() => combineRecoveryKey([shares[0], foreign[1]])).toThrow("different custody policies");
});

it("survives losing one holder end to end: split, lose a share, decrypt", async () => {
  const capsule = { schemaVersion: 1, controllerFamily: "Candlepin-2008", safeCommandHexes: ["2102000023"] };
  const { envelope, recoveryKeyJwk } = await encryptCapsuleClient(capsule);
  const shares = splitRecoveryKey(encodeJwkSecret(recoveryKeyJwk), 3, 2);

  // Holder 2 is permanently lost; holders 1 and 3 still recover the protocol.
  const surviving = [shares[0], shares[2]];
  const restored = decodeJwkSecret(combineRecoveryKey(surviving));
  const recovered = await decryptCapsuleClient(envelope, restored, envelope.digest);
  expect(recovered.capsule).toEqual(capsule);
  expect(recovered.digestMatchesAnchor).toBe(true);
});

it("produces a key that cannot be rebuilt from one surviving holder", async () => {
  const { recoveryKeyJwk } = await encryptCapsuleClient({ a: 1 });
  const shares = splitRecoveryKey(encodeJwkSecret(recoveryKeyJwk), 3, 2);
  expect(() => combineRecoveryKey([shares[1]])).toThrow("needs 2 shares");
});
