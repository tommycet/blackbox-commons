import { webcrypto } from "node:crypto";
import { capsuleDigest } from "./digest.js";

const ALGORITHM = "AES-GCM";
const IV_LENGTH = 12;

export interface EncryptedCapsule {
  iv: string;
  ciphertext: string;
  tag: string;
  digest: string;
}

export async function encryptCapsule(data: string, key: CryptoKey): Promise<EncryptedCapsule> {
  const iv = new Uint8Array(IV_LENGTH);
  webcrypto.getRandomValues(iv);
  
  const encoder = new TextEncoder();
  const plaintext = encoder.encode(data);
  
  const encrypted = await webcrypto.subtle.encrypt({ name: ALGORITHM, iv }, key, plaintext);
  
  const encryptedBytes = new Uint8Array(encrypted);
  const ciphertext = encryptedBytes.slice(0, encryptedBytes.length - 16).buffer;
  const tag = encryptedBytes.slice(encryptedBytes.length - 16).buffer;
  
  const ivBase64 = Buffer.from(iv).toString("base64");
  const ciphertextBase64 = Buffer.from(ciphertext).toString("base64");
  const tagBase64 = Buffer.from(tag).toString("base64");
  const digest = capsuleDigest(data);
  
  return {
    iv: ivBase64,
    ciphertext: ciphertextBase64,
    tag: tagBase64,
    digest,
  };
}

export async function decryptCapsule(envelope: EncryptedCapsule, key: CryptoKey): Promise<string> {
  const iv = Buffer.from(envelope.iv, "base64");
  const ciphertext = Buffer.from(envelope.ciphertext, "base64");
  const tag = Buffer.from(envelope.tag, "base64");
  
  const combined = new Uint8Array(ciphertext.length + tag.length);
  combined.set(ciphertext);
  combined.set(tag, ciphertext.length);
  
  const decrypted = await webcrypto.subtle.decrypt({ name: ALGORITHM, iv }, key, combined);
  
  const decoder = new TextDecoder();
  return decoder.decode(decrypted);
}

export async function generateCapsuleKey(): Promise<CryptoKey> {
  return webcrypto.subtle.generateKey({ name: ALGORITHM, length: 256 }, true, ["encrypt", "decrypt"]);
}

export async function exportCapsuleKey(key: CryptoKey): Promise<JsonWebKey> {
  return webcrypto.subtle.exportKey("jwk", key);
}

export async function importCapsuleKey(key: JsonWebKey): Promise<CryptoKey> {
  return webcrypto.subtle.importKey("jwk", key, { name: ALGORITHM, length: 256 }, true, ["encrypt", "decrypt"]);
}
