# Akindo 0G Bridge — Wave 3 Demo

## The 90-Second Story

1. **A legacy controller has no usable protocol documentation.** Blackbox Commons imports three opaque synthetic sessions and infers four candidate behaviors without access to hidden controller state.
2. **AI cannot silently declare truth.** A technician confirms every behavior; unconfirmed commands cannot enter the probe console or publication capsule.
3. **The claim is tested before it is published.** Two held-out scenarios must reach at least `0.80` accuracy with exactly `0` unsafe-command rate.
4. **The sensitive result never leaves the browser in plaintext.** Web Crypto canonicalizes, hashes, and encrypts the capsule with AES-256-GCM. The recovery key remains browser-local.
5. **0G makes the result durable and independently inspectable.** The ciphertext envelope is uploaded to 0G Storage; its root and capsule digest are anchored in `ProtocolCapsuleRegistry` on 0G Chain.
6. **The Protocol Passport makes the architecture legible in one glance.** Judges can download a public receipt that binds trace count, human confirmations, quality gates, encryption boundary, Storage root, registry, chain, and transaction without leaking the plaintext capsule or recovery key.
7. **Judges can attack it live.** The Falsification console lets anyone inject an unknown frame, contradict an outcome, or drop a confirmation and watch the gates block publication—while a benign retransmit is correctly tolerated. Every challenge is read-only, so the published capsule can never inherit a challenged result.
8. **Nothing has to be taken on trust.** **Verify onchain** issues an `eth_call` from the judge's own browser to the 0G registry and shows a per-field comparison. Verification bypasses our API entirely, and the browser test suite proves that a tampered Storage root, an inflated accuracy score, and an unpublished digest are each rejected.
9. **The rescue loop actually closes.** **Recover and decrypt capsule** pulls the ciphertext back from 0G Storage, decrypts it in the browser, and re-hashes the plaintext to prove it matches the anchored digest. The recovered safe commands reappear in the interface, so the protocol is genuinely readable again rather than write-only.

## Judging Criteria

### Project Vision & 0G Fit

Blackbox Commons is not an AI wrapper or generic agent. It addresses a concrete infrastructure failure: operational knowledge trapped inside undocumented controllers. 0G is load-bearing rather than decorative—Storage holds the encrypted artifact, Chain anchors its digest and safety metrics, and Compute is bounded to metadata-only explanations that cannot alter protocol truth.

### Technical Approach & Architecture

- Deterministic trace generation and held-out sessions establish reproducibility.
- Human confirmation gates both safe probes and publication.
- Browser AES-256-GCM and canonical SHA-256 prevent plaintext custody by the API.
- The API rejects envelope/capsule digest mismatches.
- The registry enforces accuracy, zero unsafe-command rate, non-empty Storage roots, and immutable `(digest, version)` publication.
- Counterfactual falsification is a first-class, tested capability rather than a claim: `packages/protocol-core/src/challenge.ts` is covered by unit, API, and browser tests.
- Onchain verification is implemented against the deployed registry, not asserted in prose: `apps/web/src/lib/verify.ts` decodes the real `getCapsule` struct returned by chain `16602`, and its tests use a captured live RPC payload plus live-chain browser assertions.
- The full write-then-read custody cycle is tested: publish, retrieve from Storage, decrypt in-browser, and re-hash against the onchain anchor.

10. **The AI is scoped, not trusted.** **Request Compute attestation** sends transition metadata to 0G Compute and returns a hashed attestation of exactly what was sent and received. Any probe command the model suggests without a human-confirmed transition behind it is visibly quarantined. Publication gates never read Compute output, and a browser test proves an attestation alone cannot unlock publication.

11. **Losing a browser no longer destroys the protocol.** **Threshold custody** splits the AES recovery key into 2-of-3 Shamir shares in the browser, offers each as a separate download, and then reconstructs the capsule from only two holders — proving the protocol survives a lost custodian while a single share remains useless.

### Stated Limitations

- Synthetic-only `Candlepin-2008` evidence; no hardware is attached.
- Key material never leaves the browser. Threshold custody makes a capsule survive a lost holder, but share distribution is a deliberate human act: the app does not transmit shares, so an operator who distributes no shares and loses their browser still loses the plaintext.
- Live evidence is on Galileo testnet and is never presented as mainnet evidence.
- Network profiles and preflight checks prevent Galileo/mainnet confusion.

### Team & Execution Signal

- Real Galileo registry deployment, 0G Storage ciphertext upload, and onchain `publishCapsule` transaction are complete.
- The repository includes frozen installs, TypeScript checks, workspace tests, verifier tests, production builds, Playwright flows, Foundry tests, and a live-capsule verifier.
- Mainnet promotion is deliberately separated from the faucet-funded rehearsal and requires a new wallet.

## Live Galileo Evidence

### Current rehearsal (2026-08-17, wallet 0x12E2…Fcb9)

- ProtocolCapsuleRegistry: `0x3e3348ec80c68c290a4113fdaf656158c23dfe33`
- CapsuleAgentRegistry (ERC-7857 Agentic ID): `0x66e17c7df373ef1446c0ea5f1877fa2ed443d133`
- Encrypted Storage root: `0xb584750067303ab84e7bd86f1ea8693135c109c2cab0e0c65e4d56a449a49fd9`
- Capsule digest: `9276ffc3a86e01b07c0e88fa7f95a9e6ed08092736e0389b86647fc40b502212`
- Publication transaction: `0xfa2b41f89cea43e627efb698735735aa8a05e64d4d5ce66a3de897e7f88b364b`
- Agentic ID mint transaction (token #1): `0x3bff06a27c02b5b622701df84e7db3a246b09133dc1e939b6f4ff5e3ef7aba1c`
- Held-out accuracy: `1.0`
- Unsafe-command rate: `0`

[Open the live publication on Galileo Chainscan](https://chainscan-galileo.0g.ai/tx/0xfa2b41f89cea43e627efb698735735aa8a05e64d4d5ce66a3de897e7f88b364b) · [Open the Agentic ID mint](https://chainscan-galileo.0g.ai/tx/0x3bff06a27c02b5b622701df84e7db3a246b09133dc1e939b6f4ff5e3ef7aba1c)

### Earlier rehearsal (2026-08-15)

- Registry: `0x024a526c3bDb22219545589d20ed343435EF22e6`
- Encrypted Storage root: `0x7bba43ac645120c0a7dea8234f4a092da3e4cdc93acd92b1a50b361ad4af0b8d`
- Capsule digest: `0d2c047adde9ab3585cc4f28a91f72da1b28cc1fa45b6afb14eb5a7e36218418`
- Publication transaction: `0x0579097b0634b8adc7c67e2b194d974721216e12192316b4965f103b59955eab`

## Honest Boundary

The current demo is synthetic-only for `Candlepin-2008`. It does not connect to physical hardware, claim access to customer traces, or present testnet evidence as mainnet evidence. The point of the product is the controlled protocol-recovery and custody workflow; hardware adapters are an explicit post-hackathon extension.
