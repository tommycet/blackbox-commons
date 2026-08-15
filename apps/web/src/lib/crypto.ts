export interface ClientEnvelope {
  iv: string;
  ciphertext: string;
  tag: string;
  digest: string;
}

export async function encryptCapsuleClient(capsule: unknown): Promise<{ envelope: ClientEnvelope; recoveryKeyJwk: JsonWebKey }> {
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = new TextEncoder().encode(canonicalJson(capsule));
  const ciphertextWithTag = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext));
  const ciphertext = ciphertextWithTag.slice(0, -16);
  const tag = ciphertextWithTag.slice(-16);
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", plaintext))).map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return { envelope: { iv: toBase64(iv), ciphertext: toBase64(ciphertext), tag: toBase64(tag), digest }, recoveryKeyJwk: await crypto.subtle.exportKey("jwk", key) };
}

export function canonicalJson(value: unknown): string { return JSON.stringify(sortKeys(value)); }

function sortKeys(value: unknown): unknown {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(sortKeys);
  return Object.fromEntries(Object.entries(value).sort(([left], [right]) => left.localeCompare(right)).map(([key, item]) => [key, sortKeys(item)]));
}

function toBase64(bytes: Uint8Array): string { return btoa(String.fromCharCode(...bytes)); }

export interface RecoveredCapsule {
  capsule: unknown;
  recomputedDigest: string;
  digestMatchesAnchor: boolean;
}

/**
 * Decrypts a retrieved 0G Storage envelope in the browser and re-derives the
 * canonical SHA-256 digest from the recovered plaintext. The caller compares
 * that digest against the onchain anchor, so a tampered ciphertext or a
 * substituted envelope cannot silently pass as authentic.
 */
export async function decryptCapsuleClient(envelope: ClientEnvelope, recoveryKeyJwk: JsonWebKey, anchoredDigest: string): Promise<RecoveredCapsule> {
  const key = await crypto.subtle.importKey("jwk", recoveryKeyJwk, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  const iv = fromBase64(envelope.iv);
  const ciphertext = fromBase64(envelope.ciphertext);
  const tag = fromBase64(envelope.tag);
  const sealed = new Uint8Array(new ArrayBuffer(ciphertext.length + tag.length));
  sealed.set(ciphertext);
  sealed.set(tag, ciphertext.length);
  let plaintext: ArrayBuffer;
  try {
    plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, sealed);
  } catch {
    throw new Error("Decryption failed: the recovery key does not match this encrypted capsule");
  }
  const bytes = new Uint8Array(plaintext);
  const recomputedDigest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))).map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return {
    capsule: JSON.parse(new TextDecoder().decode(bytes)),
    recomputedDigest,
    digestMatchesAnchor: recomputedDigest === anchoredDigest.replace(/^0x/, "").toLowerCase(),
  };
}

function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const raw = atob(value);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
  return bytes;
}
