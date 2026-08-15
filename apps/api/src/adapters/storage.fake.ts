import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { EncryptedArtifact, StorageAdapter } from "./storage.js";

export class FakeStorageAdapter implements StorageAdapter {
  constructor(private readonly directory: string) {}

  async upload(artifact: EncryptedArtifact): Promise<string> {
    const digest = createHash("sha256").update(artifact.bytes).digest("hex");
    if (digest !== artifact.digest) throw new Error("Encrypted artifact digest mismatch");
    await mkdir(this.directory, { recursive: true });
    await writeFile(join(this.directory, digest), artifact.bytes);
    return `fake://${digest}`;
  }
}
