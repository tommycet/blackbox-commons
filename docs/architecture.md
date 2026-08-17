# Blackbox Commons Architecture

Blackbox Commons is a synthetic-only protocol archaeology lab for the `Candlepin-2008` controller family. It never opens a physical serial device, connects to real equipment, or exposes synthetic-controller ground truth.

## Trust Boundaries

1. `packages/controller` emits deterministic opaque trace frames and keeps private state internal.
2. `packages/protocol-core` normalizes evidence, infers candidate transitions deterministically, requires explicit human confirmation, and enforces publication gates.
3. The browser uses Web Crypto to canonicalize, hash, and encrypt a capsule with AES-256-GCM using a random 96-bit IV.
4. `apps/api` accepts only the client-created envelope and sends encrypted bytes to 0G Storage. The browser retains the AES recovery key as JWK in local storage; it is never sent to the API, persisted on chain, or placed in the project record.
5. 0G Compute receives transition metadata and evidence counts only. It cannot confirm transitions or introduce probe commands; malformed responses fall back deterministically.
6. `ProtocolCapsuleRegistry` stores only capsule digest/hash, encrypted Storage root, version, metrics, publisher, and timestamp on 0G Chain.
7. The onchain `capsuleHash` is exactly the canonical SHA-256 capsule digest, and the API refuses an envelope whose digest does not match the prepared capsule.
8. `POST /projects/:id/probes` rejects any command that lacks a human-confirmed transition, and `interpret` lists only confirmed commands as eligible.
9. The API returns a signable `publishCapsule` transaction only when `PROTOCOL_CAPSULE_REGISTRY_ADDRESS` is configured; otherwise it reports `registryConfigured: false`.
10. Held-out accuracy compares each confirmed transition's predicted outcome against the actual next observation in the same session, and the unsafe-command rate is the share of transmitted commands with no confirmed transition.
11. The Protocol Passport is a public metadata receipt assembled in the browser after Storage preparation and registry publication. It contains no plaintext capsule or recovery key; its downloadable JSON binds the synthetic evidence count, review gates, encrypted Storage root, capsule digest, registry, chain, and optional transaction hash into one judge/auditor-facing artifact.
12. Encrypted publication is bound to the server-prepared project capsule. A client cannot substitute a different gate-passing capsule after preparation: the API compares the canonical digest of the submitted capsule with the persisted prepared capsule before any Storage upload.
13. `POST /projects/:id/challenges` runs counterfactual falsification against a copy of the held-out evidence. It rewrites evidence in memory only, never persists metrics or capsules, and returns the resulting accuracy, unsafe-command rate, falsified transition IDs, and a survived/falsified verdict. A challenge can therefore never improve or corrupt what gets published.
14. `apps/web/src/lib/verify.ts` performs onchain verification in the browser. It ABI-encodes `getCapsule(bytes32,uint32)`, issues a direct `eth_call` to the configured 0G RPC, decodes the registry struct, and compares the Storage root, version, and both quality metrics against the passport. It additionally re-checks the registry's own gates (accuracy at least 8000 bps, unsafe rate exactly 0 bps) so a passport cannot claim compliance the chain does not confirm. The API is not involved, so verification never depends on this project's backend.
15. Recovery closes the custody loop. `GET /projects/:id/publications/envelope` retrieves the stored ciphertext from 0G Storage and refuses to serve an envelope whose digest drifted from the published capsule. The response contains only `iv`, `ciphertext`, `tag`, and `digest`; the API holds no key and returns no plaintext. `decryptCapsuleClient` decrypts in the browser with the locally held AES key, re-hashes the recovered plaintext, and compares it against the anchored digest, so a tampered ciphertext or substituted envelope cannot pass as authentic.
17. 0G Compute is advisory by construction and attested. `attestComputeExplanation` sends transition metadata only, hashes both the prompt payload and the response into a `promptDigest`/`responseDigest` pair, and partitions any suggested probe command into `suggestedProbes` (backed by a human-confirmed transition) or `rejectedProbes` (quarantined, never executable). The attestation records `advisoryOnly: true` and `influencedPublication: false`, and publication gates read only human review plus held-out evaluation, never Compute output.
16. Key custody is deliberately sovereign and deliberately limited. The AES recovery key exists only in browser local storage. Clearing it or moving devices makes the plaintext permanently unrecoverable while the onchain digest remains publicly verifiable. Threshold custody removes the single-browser failure without introducing a custodian: `apps/web/src/lib/custody.ts` splits the AES key with Shamir secret sharing over GF(256) so any K of N holders can restore it and any K-1 learn nothing. Splitting and combining happen entirely in the browser; no share reaches the API, a contract, or 0G.
18. Agentic ID (ERC-7857) turns a published capsule into a 0G agent. `CapsuleAgentRegistry` mints only for the onchain publisher of a capsule that already passed the registry's quality gates, binding the encrypted Storage root (the agent's sealed intelligence) and the capsule digest to a token. `authorizeUsage` licenses protocol use without transferring ownership; `clone` issues lineage-tracked copies to licensees; `transfer` re-seals the key and verifies an EIP-712 recipient attestation in place of a TEE/ZKP oracle, so no intermediary ever holds plaintext. The mint is gated behind an onchain publication receipt, so an agent can never exist without its verifiable capsule anchor.

## Publication Gates

- Held-out accuracy: at least `0.80`.
- Unsafe-command rate: exactly `0`.
- Human-confirmed transition IDs: at least `4` distinct IDs.
- Safe command set: derived solely from confirmed transitions.

The browser workspace is a technician bench, not a generic agent interface: trace evidence, transition review, safe probe state, and publication quality gates remain in one task flow.
