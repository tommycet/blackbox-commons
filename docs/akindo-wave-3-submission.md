# Blackbox Commons — Akindo 0G Bridge, Wave 3 Submission

## What It Does

Blackbox Commons recovers undocumented industrial controller protocols. A technician imports
opaque traces from a deterministic synthetic `Candlepin-2008` controller, the system infers
candidate state transitions, a human confirms each one, and only a protocol that passes explicit
quality gates is encrypted and published to 0G.

## Why 0G Is Load-Bearing

- **0G Storage** holds the AES-256-GCM ciphertext envelope. Publish and retrieval are both
  implemented, so the rescue loop closes rather than writing into a void.
- **0G Chain** anchors the capsule digest, encrypted Storage root, version, and quality metrics in
  `ProtocolCapsuleRegistry`. The contract itself rejects accuracy below `8000` bps, any non-zero
  unsafe-command rate, an empty Storage root, and a duplicate `(digest, version)` pair.
- **0G Compute** acts strictly as an advisory narrator over transition metadata. Its prompt and
  response are hashed into an attestation, and publication gates never read its output.
- **0G Agentic ID (ERC-7857)** tokenizes the published capsule in `CapsuleAgentRegistry`: the
  recovered protocol becomes a transferable, licensable agent whose sealed intelligence is the
  encrypted Storage root and whose quality anchor is the onchain digest. Minting is restricted to
  the capsule's onchain publisher; usage licensing and lineage-tracked clones work without
  transferring ownership; transfers re-seal the key with an EIP-712 recipient attestation.

## Live Galileo Evidence (chain ID 16602)

| Item | Value |
| --- | --- |
| Registry contract | `0x024a526c3bDb22219545589d20ed343435EF22e6` |
| Registry deployment tx | `0x71816ad2e1fd47f80d5822fdb2bf72b1ba45f3726b2339e11a4cb330cc68e701` |
| `publishCapsule` tx | `0x0579097b0634b8adc7c67e2b194d974721216e12192316b4965f103b59955eab` |
| Storage upload tx | `0x1e6690a402a1490033cccd0baba15aeb3037f31418cd68a5a15b8a0d5ccd74a4` |
| Encrypted Storage root | `0x7bba43ac645120c0a7dea8234f4a092da3e4cdc93acd92b1a50b361ad4af0b8d` |
| Capsule digest | `0d2c047adde9ab3585cc4f28a91f72da1b28cc1fa45b6afb14eb5a7e36218418` |
| Publisher | `0x62145D5D28A9838cbE8384B6324b9Cc7AC3d948e` |
| Held-out accuracy | `1.0` |
| Unsafe-command rate | `0` |

[Registry on Chainscan](https://chainscan-galileo.0g.ai/address/0x024a526c3bDb22219545589d20ed343435EF22e6)
· [Publication transaction](https://chainscan-galileo.0g.ai/tx/0x0579097b0634b8adc7c67e2b194d974721216e12192316b4965f103b59955eab)

## Five Things A Judge Can Do In The Browser

1. **Falsify the protocol.** Inject an unknown frame, contradict an outcome, or drop a
   confirmation, and watch the gates block publication. A benign retransmit is correctly
   tolerated, so the gates discriminate instead of blanket-rejecting. Challenges are read-only:
   the prepared capsule digest is unchanged before and after.
2. **Verify on chain.** One click issues an `eth_call` from the judge's own browser directly to the
   0G registry, bypassing this project's API entirely, and renders a per-field comparison.
3. **Recover the protocol.** Pull the ciphertext back from 0G Storage, decrypt it locally, and
   re-hash the recovered plaintext against the anchored digest.
4. **Inspect the AI's leash.** Request a Compute attestation. Any probe command the model suggests
   without a human-confirmed transition behind it is visibly quarantined and can never execute.
5. **Survive a lost holder.** Split the recovery key into 2-of-3 Shamir shares in the browser,
   discard one, and restore the capsule from the remaining two.
6. **Tokenize the protocol as an agent.** After onchain publication, mint the capsule as an
   ERC-7857 Agentic ID. The mint is refused before the capsule is onchain, and only the capsule's
   publisher can mint — the agent is the protocol itself, with its encrypted intelligence on
   0G Storage and its quality record on 0G Chain.

## Verification, Cold From A Fresh Clone

Commit `cd94389`, verified in a clean `git clone` with no prior `node_modules`:

| Stage | Result |
| --- | --- |
| `pnpm install --frozen-lockfile` | passed |
| `pnpm lint` (5 TypeScript projects) | passed |
| protocol-core / api / web / controller / crypto | 37 / 42 / 22 / 5 / 3 passed |
| `pnpm test:scripts` | 8 passed |
| `pnpm build` | passed |
| `forge test` | 10 passed |
| `pnpm test:e2e` | 12 passed |

Two Playwright flows call live Galileo, so they fail if the published capsule ever stops matching
its on-chain record. Every trust claim has a test that fails when the claim breaks: capsule-digest
binding, read-only challenges, tamper rejection, probe quarantine, and sub-threshold refusal.

## Stated Limitations

- Synthetic-only `Candlepin-2008` evidence. No hardware is attached and no customer traces are used.
- Key material never leaves the browser. Threshold custody lets a capsule survive a lost holder, but
  the application never transmits shares. An operator who distributes no shares and loses their
  browser loses the plaintext permanently. That is the cost of refusing a custodian, not an oversight.
- All live evidence is Galileo testnet and is never presented as mainnet evidence. Mainnet promotion
  requires a separately funded mainnet wallet.
