/**
 * Threshold key custody over GF(256) using Shamir secret sharing.
 *
 * The AES recovery key is split into N shares such that any K of them
 * reconstruct it and any K-1 reveal nothing. Shares are generated and combined
 * entirely in the browser: no server, contract, or 0G component ever receives a
 * share or the reconstructed key. This removes the single-browser custody
 * failure without introducing a custodian.
 */

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);

(() => {
  let value = 1;
  for (let index = 0; index < 255; index += 1) {
    EXP[index] = value;
    LOG[value] = index;
    value ^= (value << 1) ^ (value & 0x80 ? 0x11b : 0);
    value &= 0xff;
  }
  for (let index = 255; index < 512; index += 1) EXP[index] = EXP[index - 255];
})();

function mul(a: number, b: number): number {
  return a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]];
}

function div(a: number, b: number): number {
  if (b === 0) throw new Error("Division by zero in GF(256)");
  return a === 0 ? 0 : EXP[LOG[a] + 255 - LOG[b]];
}

export interface CustodyShare {
  /** 1-based share index, also the x coordinate. Never 0. */
  index: number;
  threshold: number;
  totalShares: number;
  /** Base64 share payload; carries no plaintext key material on its own. */
  payload: string;
}

export function splitRecoveryKey(secret: Uint8Array, totalShares: number, threshold: number): CustodyShare[] {
  if (!Number.isInteger(totalShares) || !Number.isInteger(threshold)) throw new Error("Share counts must be integers");
  if (threshold < 2) throw new Error("Threshold must be at least 2 so a single holder cannot recover alone");
  if (totalShares < threshold) throw new Error("Total shares cannot be fewer than the threshold");
  if (totalShares > 255) throw new Error("At most 255 shares are supported");
  if (secret.length === 0) throw new Error("Secret must not be empty");

  const shares: number[][] = Array.from({ length: totalShares }, () => []);
  for (const byte of secret) {
    const coefficients = new Uint8Array(threshold);
    crypto.getRandomValues(coefficients);
    coefficients[0] = byte;
    for (let shareIndex = 1; shareIndex <= totalShares; shareIndex += 1) {
      let accumulator = 0;
      for (let power = threshold - 1; power >= 0; power -= 1) {
        accumulator = mul(accumulator, shareIndex) ^ coefficients[power];
      }
      shares[shareIndex - 1].push(accumulator);
    }
  }
  return shares.map((bytes, offset) => ({
    index: offset + 1,
    threshold,
    totalShares,
    payload: toBase64(Uint8Array.from(bytes)),
  }));
}

export function combineRecoveryKey(shares: CustodyShare[]): Uint8Array {
  if (shares.length === 0) throw new Error("At least one share is required");
  const threshold = shares[0].threshold;
  if (shares.some((share) => share.threshold !== threshold)) throw new Error("Shares belong to different custody policies");
  const indices = new Set(shares.map((share) => share.index));
  if (indices.size !== shares.length) throw new Error("Duplicate share indices cannot be combined");
  if (shares.length < threshold) throw new Error(`This capsule needs ${threshold} shares; ${shares.length} provided`);

  const selected = shares.slice(0, threshold);
  const decoded = selected.map((share) => fromBase64(share.payload));
  const length = decoded[0].length;
  if (decoded.some((bytes) => bytes.length !== length)) throw new Error("Share payloads have inconsistent lengths");

  const secret = new Uint8Array(length);
  for (let position = 0; position < length; position += 1) {
    let value = 0;
    for (let outer = 0; outer < threshold; outer += 1) {
      let numerator = 1;
      let denominator = 1;
      for (let inner = 0; inner < threshold; inner += 1) {
        if (inner === outer) continue;
        numerator = mul(numerator, selected[inner].index);
        denominator = mul(denominator, selected[outer].index ^ selected[inner].index);
      }
      value ^= mul(decoded[outer][position], div(numerator, denominator));
    }
    secret[position] = value;
  }
  return secret;
}

export function encodeJwkSecret(jwk: JsonWebKey): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(jwk));
}

export function decodeJwkSecret(bytes: Uint8Array): JsonWebKey {
  return JSON.parse(new TextDecoder().decode(bytes)) as JsonWebKey;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  const raw = atob(value);
  const bytes = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
  return bytes;
}
