import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export interface EncryptedArtifact {
  bytes: Uint8Array;
  digest: string;
}

export interface StorageAdapter {
  upload(artifact: EncryptedArtifact): Promise<string>;
}

export interface ZeroGStorageClient {
  uploadEncryptedFile(filePath: string): Promise<{ root: string }>;
}

export class ZeroGStorageAdapter implements StorageAdapter {
  constructor(private readonly client: ZeroGStorageClient) {}

  async upload(artifact: EncryptedArtifact): Promise<string> {
    const actualDigest = createHash("sha256").update(artifact.bytes).digest("hex");
    if (actualDigest !== artifact.digest) throw new Error("Encrypted artifact digest mismatch");
    const directory = await mkdtemp(join(tmpdir(), "blackbox-ciphertext-"));
    const filePath = join(directory, `${artifact.digest}.bin`);
    try {
      await writeFile(filePath, artifact.bytes);
      const { root } = await this.client.uploadEncryptedFile(filePath);
      if (!root) throw new Error("0G Storage returned an empty root");
      return root;
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
}
