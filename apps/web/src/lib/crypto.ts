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
