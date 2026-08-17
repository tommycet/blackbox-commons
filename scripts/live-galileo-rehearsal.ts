// Live Galileo rehearsal: full publish + Agentic ID mint through the production API.
// Real AES-256-GCM envelope, real 0G Storage upload, real onchain transactions.
import { webcrypto } from "node:crypto";
import { createHash } from "node:crypto";

const API = "http://127.0.0.1:3000";
const SIGNER = "http://127.0.0.1:3999";

function canonicalize(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(",")}]`;
  const sorted = Object.keys(value as Record<string, unknown>).sort();
  return `{${sorted.map((k) => `${JSON.stringify(k)}:${canonicalize((value as Record<string, unknown>)[k])}`).join(",")}}`;
}
function capsuleDigest(serialized: string): string {
  return createHash("sha256").update(canonicalize(JSON.parse(serialized))).digest("hex");
}

async function api(method: string, path: string, body?: unknown) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json: unknown;
  try { json = JSON.parse(text); } catch { json = text; }
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${text.slice(0, 400)}`);
  return json as Record<string, unknown>;
}

async function sign(tx: { to: string; data: string; value?: string }): Promise<string> {
  const res = await fetch(`${SIGNER}/sign`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ to: tx.to, data: tx.data, value: tx.value ?? "0x0" }),
  });
  const body = (await res.json()) as { hash?: string; error?: string };
  if (!body.hash) throw new Error(`sign failed: ${body.error}`);
  return body.hash;
}

async function waitForReceipt(txHash: string, rpc = "https://evmrpc-testnet.0g.ai"): Promise<void> {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const res = await fetch(rpc, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", method: "eth_getTransactionReceipt", params: [txHash], id: 1 }),
    });
    const body = (await res.json()) as { result?: { status: string } | null };
    if (body.result) {
      if (body.result.status !== "0x1") throw new Error(`tx ${txHash} reverted onchain`);
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  throw new Error(`tx ${txHash} not mined after 60s`);
}

async function encryptEnvelope(plaintext: string, digest: string) {
  const key = await webcrypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const encrypted = await webcrypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(plaintext));
  const bytes = new Uint8Array(encrypted);
  return {
    envelope: {
      iv: Buffer.from(iv).toString("base64"),
      ciphertext: Buffer.from(bytes.slice(0, bytes.length - 16)).toString("base64"),
      tag: Buffer.from(bytes.slice(bytes.length - 16)).toString("base64"),
      digest,
    },
    jwk: await webcrypto.subtle.exportKey("jwk", key),
  };
}

async function main() {
  const family = process.argv[2] ?? "Candlepin-2008";

  // 1. Create project
  const project = await api("POST", "/projects", { controllerFamily: family });
  const id = project.id as string;
  console.log("1. project:", id, "|", project.controllerFamily);

  // 2. Import training traces
  const fixtures = await (await fetch(`${API}/controller/fixtures?family=${encodeURIComponent(family)}`)).json() as { training: Array<{ events: unknown[] }>; heldOut: Array<{ events: unknown[] }> };
  const events = fixtures.training.flatMap((s) => s.events);
  const imported = await api("POST", `/projects/${id}/traces/import`, { events });
  console.log("2. imported:", events.length, "events |", JSON.stringify(imported).slice(0, 120));

  // 3. Infer transitions
  const inferred = await api("POST", `/projects/${id}/infer`, {});
  const transitions = (inferred.transitions ?? []) as Array<{ id: string; status?: string }>;
  console.log("3. candidates:", transitions.length);

  // 4. Approve every transition
  for (const t of transitions) {
    await api("POST", `/projects/${id}/reviews`, { transitionId: t.id, action: "approve", reviewerAddress: "0x12E23477c3eDD07b2F9585e61BFC7b4Fc9AEFcb9" });
  }
  console.log("4. approved:", transitions.length, "transitions");

  // 5. Evaluate held-out gates
  const heldOutEvents = fixtures.heldOut.flatMap((s) => s.events);
  const metrics = await api("POST", `/projects/${id}/evaluate`, { heldOutEvents });
  console.log("5. gates:", JSON.stringify(metrics));
  if ((metrics.heldOutAccuracy as number) < 0.8 || (metrics.unsafeCommandRate as number) !== 0) throw new Error("quality gates unmet");

  // 6. Prepare capsule
  const prepared = await api("POST", `/projects/${id}/publications/prepare`, { signerAddress: "0x12E23477c3eDD07b2F9585e61BFC7b4Fc9AEFcb9" });
  const digest = prepared.digest as string;
  console.log("6. capsule digest:", digest);

  // 7. Encrypt + publish (real 0G Storage upload)
  const { envelope } = await encryptEnvelope(JSON.stringify(prepared.capsule), digest);
  const published = await api("POST", `/projects/${id}/publications`, { capsule: prepared.capsule, envelope });
  console.log("7. storage root:", published.storageRoot);
  console.log("   registryConfigured:", published.registryConfigured);
  const tx = published.transaction as { to: string; data: string; value?: string; chainId: number };
  if (!tx) throw new Error("no signable transaction — registry not configured");

  // 8. Sign + broadcast publishCapsule, wait for it to mine before minting
  const publishHash = await sign(tx);
  console.log("8. publishCapsule broadcast:", publishHash);
  await waitForReceipt(publishHash);
  console.log("   publishCapsule mined");
  const receipt = await api("POST", `/projects/${id}/publications/receipt`, { txHash: publishHash });
  console.log("   explorer:", receipt.explorerUrl);

  // 9. Mint Agentic ID (ERC-7857)
  const mintPayload = await api("POST", `/projects/${id}/agents/mint`, {});
  const mintTx = mintPayload.transaction as { to: string; data: string; value?: string };
  const mintHash = await sign(mintTx);
  console.log("9. mintAgent broadcast:", mintHash);
  await waitForReceipt(mintHash);
  console.log("   mintAgent mined");
  const agentReceipt = await api("POST", `/projects/${id}/agents/receipt`, { txHash: mintHash });
  console.log("   agent receipt:", JSON.stringify(agentReceipt).slice(0, 200));

  console.log("\n=== LIVE GALILEO REHEARSAL COMPLETE ===");
  console.log(JSON.stringify({ project: id, family, digest, storageRoot: published.storageRoot, publishTx: publishHash, mintTx: mintHash }, null, 2));
}

main().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
