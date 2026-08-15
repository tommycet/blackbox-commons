import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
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

  async download(root: string): Promise<Uint8Array> {
    const digest = root.replace(/^fake:\/\//, "");
    if (!/^[0-9a-f]{64}$/.test(digest)) throw new Error(`Unknown storage root: ${root}`);
    return new Uint8Array(await readFile(join(this.directory, digest)));
  }
}
