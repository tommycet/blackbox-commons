import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FakeStorageAdapter } from "./storage.fake.js";
import { ZeroGStorageAdapter } from "./storage.js";

const encrypted = new TextEncoder().encode("ciphertext-only-content");
const digest = createHash("sha256").update(encrypted).digest("hex");

describe("storage adapters", () => {
  it("writes only encrypted bytes in the fake adapter", async () => {
    const directory = await mkdtemp(join(tmpdir(), "blackbox-storage-test-"));
    try {
      const root = await new FakeStorageAdapter(directory).upload({ bytes: encrypted, digest });
      expect(root).toBe(`fake://${digest}`);
      expect(await readFile(join(directory, digest), "utf8")).toBe("ciphertext-only-content");
    } finally { await rm(directory, { recursive: true, force: true }); }
  });

  it("rejects altered bytes before calling 0G", async () => {
    const adapter = new ZeroGStorageAdapter({ uploadEncryptedFile: async () => ({ root: "0g://never" }) });
    await expect(adapter.upload({ bytes: encrypted, digest: "00".repeat(32) })).rejects.toThrow("digest mismatch");
  });
});
