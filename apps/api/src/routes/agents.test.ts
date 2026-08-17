import { describe, expect, it } from "vitest";
import { Interface } from "ethers";
import { buildApp } from "../server.js";
import { ProjectRepository } from "../repositories/project-repository.js";
import { FakeAgentAdapter } from "../adapters/agents.fake.js";

function publishedRecord(repository: ProjectRepository, id: string) {
  const record = repository.ensure(id);
  record.publication = { storageRoot: "0g://sealed-root", digest: "ab".repeat(32), version: 1, txHash: `0x${"11".repeat(32)}` };
  return record;
}

describe("agentic ID routes", () => {
  it("refuses to mint before the capsule is onchain", async () => {
    const repository = new ProjectRepository();
    const app = buildApp({ repository, agents: new FakeAgentAdapter() });
    repository.ensure("p1");
    const response = await app.inject({ method: "POST", url: "/projects/p1/agents/mint" });
    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({ code: "CAPSULE_NOT_ONCHAIN" });
    await app.close();
  });

  it("refuses to mint when no agent registry is configured", async () => {
    const repository = new ProjectRepository();
    const app = buildApp({ repository });
    publishedRecord(repository, "p1");
    const response = await app.inject({ method: "POST", url: "/projects/p1/agents/mint" });
    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({ code: "AGENT_REGISTRY_NOT_CONFIGURED" });
    await app.close();
  });

  it("builds a mint transaction bound to the published capsule", async () => {
    const repository = new ProjectRepository();
    const app = buildApp({ repository, agents: new FakeAgentAdapter() });
    publishedRecord(repository, "p1");
    const response = await app.inject({ method: "POST", url: "/projects/p1/agents/mint" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ agentRegistryConfigured: true, transaction: { chainId: 16661 } });
    const record = repository.get("p1")!;
    expect(record.agent?.sealedKeyBlob).toBe("0g://sealed-root");
    await app.close();
  });

  it("records a mint receipt with explorer URL", async () => {
    const repository = new ProjectRepository();
    const app = buildApp({ repository, agents: new FakeAgentAdapter() });
    publishedRecord(repository, "p1");
    await app.inject({ method: "POST", url: "/projects/p1/agents/mint" });
    const txHash = `0x${"22".repeat(32)}`;
    const response = await app.inject({ method: "POST", url: "/projects/p1/agents/receipt", payload: { txHash, tokenId: 1 } });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ mintTxHash: txHash, tokenId: 1 });
    expect(response.json().explorerUrl).toContain(txHash);
    await app.close();
  });

  it("rejects a receipt before any mint was prepared", async () => {
    const repository = new ProjectRepository();
    const app = buildApp({ repository, agents: new FakeAgentAdapter() });
    repository.ensure("p1");
    const response = await app.inject({ method: "POST", url: "/projects/p1/agents/receipt", payload: { txHash: `0x${"22".repeat(32)}` } });
    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({ code: "AGENT_NOT_PREPARED" });
    await app.close();
  });

  it("rejects malformed receipt transaction hashes", async () => {
    const repository = new ProjectRepository();
    const app = buildApp({ repository, agents: new FakeAgentAdapter() });
    publishedRecord(repository, "p1");
    await app.inject({ method: "POST", url: "/projects/p1/agents/mint" });
    const response = await app.inject({ method: "POST", url: "/projects/p1/agents/receipt", payload: { txHash: "nothex" } });
    expect(response.statusCode).toBe(400);
    await app.close();
  });
});

describe("ZeroGAgentAdapter payload binding", () => {
  it("encodes the capsule digest and sealed blob into mintAgent calldata", async () => {
    const { ZeroGAgentAdapter } = await import("../adapters/agents.js");
    const digest = "cd".repeat(32);
    const payload = await new ZeroGAgentAdapter("0x0000000000000000000000000000000000007857").buildMintPayload(digest, 3, "0g://sealed");
    const decoded = new Interface(["function mintAgent(bytes32,uint32,string)"]).decodeFunctionData("mintAgent", payload.data);
    expect(decoded[0]).toBe(`0x${digest}`);
    expect(decoded[1]).toBe(3n);
    expect(decoded[2]).toBe("0g://sealed");
  });
});
