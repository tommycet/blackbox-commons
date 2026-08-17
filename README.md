# Blackbox Commons

**Turn a black-box legacy controller trace into a human-confirmed, encrypted protocol capsule.**

Blackbox Commons is built for the 0G Bridge Buildathon. The demo uses a deterministic synthetic `Candlepin-2008` controller: technicians inspect opaque frames, label physical outcomes, explicitly confirm inferred transitions, and only then prepare a publishable capsule.

## What Is Real

- Deterministic synthetic controller, protocol inference, review ledger, and publish gates.
- Counterfactual falsification console that lets a reviewer attack the inferred protocol read-only.
- One-click browser verification that reads the 0G registry directly by `eth_call`, with no dependency on this project's API.
- Threshold key custody: 2-of-3 Shamir shares generated in-browser so a lost holder does not destroy a protocol.
- Attested 0G Compute advisory layer that hashes its own prompt and response and quarantines unconfirmed probe suggestions.
- ERC-7857 Agentic ID registry (`CapsuleAgentRegistry`): a published capsule is tokenized as a transferable, licensable 0G agent whose encrypted intelligence is the 0G Storage root and whose quality anchor is the 0G Chain digest. Only the onchain publisher can mint; usage licensing (`authorizeUsage`) and lineage-tracked clones work without transferring ownership; transfers re-seal the key with an EIP-712 recipient attestation instead of a trusted oracle.
- Recovery path that pulls the ciphertext back from 0G Storage, decrypts it in the browser, and re-hashes it against the onchain anchor.
- AES-256-GCM encrypted capsule envelopes, canonical SHA-256 digests, and 0G Storage adapter.
- 0G Chain registry contract with local Foundry tests.
- 0G Compute Router adapter with metadata-only input and deterministic failure fallback.
- React technician workspace, Fastify API, offline fake storage/registry integration tests.

## What Requires Operator Credentials

- A funded 0G mainnet signer to upload encrypted evidence and deploy/publish the registry transaction.
- A 0G Compute Router API key for optional explanations.
- `CAPSULE_AGENT_REGISTRY_ADDRESS` after deploying `CapsuleAgentRegistry` (ERC-7857 Agentic ID).

No real hardware support, firmware flashing, marketplace, or generic agent loop is included.

## Quick Start (judge run, < 2 minutes)

```bash
git clone https://github.com/tommycet/blackbox-commons.git
cd blackbox-commons
pnpm install
pnpm --filter @blackbox/api dev &      # deterministic API on :3000 (fake storage, no keys needed)
pnpm --filter @blackbox/web dev        # workspace on :5173
```

Open http://localhost:5173, pick a controller family, click **Create project**, confirm four
transitions, then **Prepare encrypted capsule**. Everything up to the onchain publish runs with
zero credentials; the publish and Agentic ID mint buttons activate only when a registry address
is configured and a wallet is connected.

Full verification from a fresh clone: `pnpm lint && pnpm test && pnpm test:e2e`, plus
`cd contracts && forge test` (24 contract tests) — see `docs/reproduction.md`.

See `docs/architecture.md` and `docs/reproduction.md` for system boundaries, verification, and the mainnet evidence checklist.

Start with [the Galileo testnet rehearsal](docs/galileo-rehearsal.md) before deploying to mainnet.

For the Akindo Wave 3 judge walkthrough, use [the 90-second demo brief](docs/akindo-wave-3-demo.md).
