import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { ZeroGStorageAdapter, type ZeroGStorageClient } from "./storage.js";

const bytes = new TextEncoder().encode('{"iv":"x","ciphertext":"y","tag":"z"}');
const digest = createHash("sha256").update(bytes).digest("hex");

describe("ZeroGStorageAdapter", () => {
  it("uploads only ciphertext bytes and returns the storage root", async () => {
    let uploadedContent = "";
    const client: ZeroGStorageClient = {
      async uploadEncryptedFile(filePath) {
        uploadedContent = await readFile(filePath, "utf8");
        return { root: "0g://root-hash" };
      },
    };
    const root = await new ZeroGStorageAdapter(client).upload({ bytes, digest });
    expect(root).toBe("0g://root-hash");
    expect(uploadedContent).toBe('{"iv":"x","ciphertext":"y","tag":"z"}');
    expect(uploadedContent).not.toContain("Candlepin-2008");
  });

  it("rejects an empty root from 0G Storage", async () => {
    const client: ZeroGStorageClient = { async uploadEncryptedFile() { return { root: "" }; } };
    await expect(new ZeroGStorageAdapter(client).upload({ bytes, digest })).rejects.toThrow("empty root");
  });

  it("propagates upload failures without leaving the ciphertext on disk", async () => {
    let seenPath = "";
    const client: ZeroGStorageClient = {
      async uploadEncryptedFile(filePath) { seenPath = filePath; throw new Error("indexer unavailable"); },
    };
    await expect(new ZeroGStorageAdapter(client).upload({ bytes, digest })).rejects.toThrow("indexer unavailable");
    await expect(readFile(seenPath, "utf8")).rejects.toThrow();
  });
});
