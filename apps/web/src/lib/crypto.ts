export interface ClientEnvelope {
  iv: string;
  ciphertext: string;
  tag: string;
  digest: string;
}

export async function encryptCapsuleClient(capsule: unknown): Promise<{ envelope: ClientEnvelope; recoveryKeyJwk: JsonWebKey }> {
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = new TextEncoder().encode(JSON.stringify(capsule));
  const ciphertextWithTag = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext));
  const ciphertext = ciphertextWithTag.slice(0, -16);
  const tag = ciphertextWithTag.slice(-16);
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", plaintext))).map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return {
    envelope: { iv: toBase64(iv), ciphertext: toBase64(ciphertext), tag: toBase64(tag), digest },
    recoveryKeyJwk: await crypto.subtle.exportKey("jwk", key),
  };
}

function toBase64(bytes: Uint8Array): string { return btoa(String.fromCharCode(...bytes)); }
