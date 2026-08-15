import { createHash } from "crypto";

export function capsuleDigest(data: string): string {
  const canonical = canonicalize(data);
  const hash = createHash("sha256").update(canonical).digest("hex");
  return hash;
}

function canonicalize(obj: string): string {
  const parsed = JSON.parse(obj);
  return JSON.stringify(sortKeys(parsed));
}

function sortKeys<T>(value: T): T {
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(sortKeys) as unknown as T;
  }
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(value).sort()) {
    sorted[key] = sortKeys(value[key as keyof typeof value]);
  }
  return sorted as T;
}
