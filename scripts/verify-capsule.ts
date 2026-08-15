import { readFile } from "node:fs/promises";
import { capsuleDigest } from "@blackbox/protocol-crypto";
import { buildPublishableCapsule, type ProtocolCapsule } from "@blackbox/protocol-core";

export interface RegistryMetadata {
  digest: string;
  storageRoot: string;
  version: number;
  heldOutAccuracy: number;
  unsafeCommandRate: number;
}

export async function verifyCapsule(capsule: ProtocolCapsule, registry: RegistryMetadata): Promise<void> {
  const digest = capsuleDigest(JSON.stringify(capsule));
  if (digest !== registry.digest) throw new Error("digest mismatch");
  if (!registry.storageRoot) throw new Error("missing storage root");
  if (capsule.heldOutAccuracy !== registry.heldOutAccuracy) throw new Error("accuracy mismatch");
  if (capsule.unsafeCommandRate !== registry.unsafeCommandRate) throw new Error("unsafe command rate mismatch");
  buildPublishableCapsule(capsule);
}

async function main(): Promise<void> {
  const argumentIndex = process.argv.indexOf("--fixture");
  if (argumentIndex === -1 || !process.argv[argumentIndex + 1]) throw new Error("Usage: tsx scripts/verify-capsule.ts --fixture <path>");
  const fixture = JSON.parse(await readFile(process.argv[argumentIndex + 1], "utf8")) as { capsule: ProtocolCapsule; registry: RegistryMetadata };
  await verifyCapsule(fixture.capsule, fixture.registry);
  console.log(`Verified capsule ${fixture.registry.digest} at ${fixture.registry.storageRoot}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((error: unknown) => { console.error(error); process.exitCode = 1; });
