import { networkForChain } from "./chain";

export interface OnchainCapsuleRecord {
  publisher: string;
  storageRoot: string;
  version: number;
  heldOutAccuracyBps: number;
  unsafeCommandRateBps: number;
  timestamp: number;
}

export interface VerificationCheck {
  label: string;
  expected: string;
  actual: string;
  passed: boolean;
}

export interface VerificationReport {
  chainId: number;
  rpcUrl: string;
  registryAddress: string;
  record?: OnchainCapsuleRecord;
  checks: VerificationCheck[];
  verified: boolean;
}

const GET_CAPSULE_SELECTOR = "0x26996ee6";

export function encodeGetCapsuleCall(capsuleDigest: string, version: number): string {
  const digest = capsuleDigest.replace(/^0x/, "").toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(digest)) throw new Error("Capsule digest must be a 32-byte hex value");
  if (!Number.isInteger(version) || version < 0) throw new Error("Version must be a non-negative integer");
  return `${GET_CAPSULE_SELECTOR}${digest}${version.toString(16).padStart(64, "0")}`;
}

export function decodeCapsuleRecord(result: string): OnchainCapsuleRecord | undefined {
  const body = result.replace(/^0x/, "");
  if (body.length < 64 * 8) return undefined;
  const word = (index: number) => body.slice(index * 64, (index + 1) * 64);
  const structBase = Number.parseInt(word(0), 16) / 32;
  if (!Number.isInteger(structBase) || structBase < 1) return undefined;
  const publisher = `0x${word(structBase).slice(24)}`;
  if (/^0x0{40}$/.test(publisher)) return undefined;
  const rootWord = structBase + Number.parseInt(word(structBase + 1), 16) / 32;
  const rootLength = Number.parseInt(word(rootWord), 16);
  if (!Number.isInteger(rootLength) || rootLength <= 0) return undefined;
  const rootHex = body.slice((rootWord + 1) * 64, (rootWord + 1) * 64 + rootLength * 2);
  if (rootHex.length !== rootLength * 2) return undefined;
  const storageRoot = new TextDecoder().decode(Uint8Array.from(rootHex.match(/.{2}/g) ?? [], (byte) => Number.parseInt(byte, 16)));
  return {
    publisher,
    storageRoot,
    version: Number.parseInt(word(structBase + 2), 16),
    heldOutAccuracyBps: Number.parseInt(word(structBase + 3), 16),
    unsafeCommandRateBps: Number.parseInt(word(structBase + 4), 16),
    timestamp: Number.parseInt(word(structBase + 5), 16),
  };
}

export function buildChecks(expected: { storageRoot: string; version: number; heldOutAccuracy: number; unsafeCommandRate: number }, record: OnchainCapsuleRecord): VerificationCheck[] {
  const expectedAccuracyBps = Math.round(expected.heldOutAccuracy * 10_000);
  const expectedUnsafeBps = Math.round(expected.unsafeCommandRate * 10_000);
  return [
    { label: "Encrypted Storage root", expected: expected.storageRoot, actual: record.storageRoot, passed: record.storageRoot === expected.storageRoot },
    { label: "Capsule version", expected: String(expected.version), actual: String(record.version), passed: record.version === expected.version },
    { label: "Held-out accuracy", expected: `${expectedAccuracyBps} bps`, actual: `${record.heldOutAccuracyBps} bps`, passed: record.heldOutAccuracyBps === expectedAccuracyBps },
    { label: "Unsafe-command rate", expected: `${expectedUnsafeBps} bps`, actual: `${record.unsafeCommandRateBps} bps`, passed: record.unsafeCommandRateBps === expectedUnsafeBps },
    { label: "Registry accuracy gate", expected: "at least 8000 bps", actual: `${record.heldOutAccuracyBps} bps`, passed: record.heldOutAccuracyBps >= 8000 },
    { label: "Registry unsafe gate", expected: "exactly 0 bps", actual: `${record.unsafeCommandRateBps} bps`, passed: record.unsafeCommandRateBps === 0 },
  ];
}

export async function verifyPassportOnchain(
  passport: { chainId: number; registryAddress: string; capsuleDigest: string; storageRoot: string; version: number; heldOutAccuracy: number; unsafeCommandRate: number },
  fetchImpl: typeof fetch = fetch,
): Promise<VerificationReport> {
  const network = networkForChain(passport.chainId);
  const response = await fetchImpl(network.rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to: passport.registryAddress, data: encodeGetCapsuleCall(passport.capsuleDigest, passport.version) }, "latest"] }),
  });
  if (!response.ok) throw new Error(`0G RPC returned HTTP ${response.status}`);
  const payload = (await response.json()) as { result?: string; error?: { message?: string } };
  if (payload.error) throw new Error(payload.error.message ?? "0G RPC rejected the registry call");
  const record = payload.result ? decodeCapsuleRecord(payload.result) : undefined;
  const base = { chainId: network.chainId, rpcUrl: network.rpcUrl, registryAddress: passport.registryAddress };
  if (!record) {
    return { ...base, checks: [{ label: "Registry record", expected: "published capsule", actual: "not found", passed: false }], verified: false };
  }
  const checks = buildChecks(passport, record);
  return { ...base, record, checks, verified: checks.every((check) => check.passed) };
}
