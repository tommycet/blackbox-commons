import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Indexer, ZgFile } from "@0gfoundation/0g-storage-ts-sdk";
import type { Signer } from "ethers";

export interface EncryptedArtifact {
  bytes: Uint8Array;
  digest: string;
}

export interface StorageAdapter {
  upload(artifact: EncryptedArtifact): Promise<string>;
  download?(root: string): Promise<Uint8Array>;
}

export interface ZeroGStorageClient {
  uploadEncryptedFile(filePath: string): Promise<{ root: string }>;
  downloadEncryptedFile(root: string): Promise<Uint8Array>;
}

export function createZeroGStorageClient(options: { indexerUrl: string; blockchainRpc: string; signer: Signer }): ZeroGStorageClient {
  const indexer = new Indexer(options.indexerUrl);
  return {
    async uploadEncryptedFile(filePath: string): Promise<{ root: string }> {
      const file = await ZgFile.fromFilePath(filePath);
      try {
        const [result, error] = await indexer.upload(file, options.blockchainRpc, options.signer);
        if (error) throw error;
        if ("rootHash" in result) return { root: result.rootHash };
        return { root: result.rootHashes[0] };
      } finally {
        await file.close();
      }
    },
    async downloadEncryptedFile(root: string): Promise<Uint8Array> {
      const [blob, error] = await indexer.downloadToBlob(root, { proof: true });
      if (error) throw error;
      if (!blob) throw new Error("0G Storage returned no data for the requested root");
      return new Uint8Array(await blob.arrayBuffer());
    },
  };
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

  async download(root: string): Promise<Uint8Array> {
    if (!root) throw new Error("A 0G Storage root is required");
    return this.client.downloadEncryptedFile(root);
  }
}
