# Reproduction and Submission Evidence

## Local Run

Requires Node.js `22.5.0` or newer (the API uses Node's built-in `node:sqlite` driver).

```bash
pnpm install --frozen-lockfile
pnpm lint
pnpm test
pnpm --filter @blackbox/web build
cd contracts && forge test
cd ..
pnpm generate:fixtures
pnpm verify:capsule
```

The fixture verifier prints a matching digest, `0.90` held-out accuracy, zero unsafe-command rate, and four confirmed transitions.

## Run the App

```bash
# terminal 1
pnpm --filter @blackbox/api dev

# terminal 2
pnpm --filter @blackbox/web dev
```

The Vite development server proxies `/projects` and `/controller` to the API. For separate browser/API deployments, set `VITE_API_BASE_URL` to the API origin and set `BLACKBOX_WEB_ORIGIN` to the exact browser origin (for example, `https://app.example.com`). The API permits only that configured origin; it does not enable wildcard CORS.

## Production Startup Preflight

The API commands load the repository-root `.env` automatically. `.env` is ignored by Git; begin with `.env.example` for mainnet or `.env.galileo.example` for a testnet rehearsal. Before starting the API in real-Storage mode, verify the configured RPC reaches the selected 0G network and that the configured registry has deployed bytecode:

```bash
pnpm preflight:production
pnpm --filter @blackbox/api start
```

`start` sets `NODE_ENV=production`, requires all Storage and registry variables, and refuses to start unless the RPC returns the chain selected by `ZERO_G_NETWORK` (`16661` for mainnet or `16602` for Galileo), the registry address contains contract code, and the Storage signer has a non-zero 0G balance. Use `pnpm --filter @blackbox/api dev` for local fake-storage development.

## Publish From the Browser

1. Click **Create project** to import the synthetic trace and infer candidates.
2. Confirm at least four transitions; the panel unlocks once accuracy is at least `0.80` and the unsafe-command rate is `0`.
3. Click **Prepare encrypted capsule**. The browser encrypts the capsule, stores the recovery JWK under `blackbox-recovery-key:<digest>` in local storage, and the API uploads only the ciphertext envelope.
4. Click **Publish to configured 0G network** to sign the prepared `publishCapsule` transaction with an injected wallet. The API records the receipt and returns the network-specific Chainscan URL.
5. Use **Download protocol passport** to export the privacy-safe public evidence receipt. It contains the digest, metrics, encrypted Storage root, registry, chain, and transaction hash, but never the plaintext capsule or browser recovery key.

## Falsification Console

After confirming transitions, the workspace exposes four counterfactual attacks against the inferred protocol:

| Challenge | Question it answers |
| --- | --- |
| Duplicate a response | Does a harmless duplicated response leave the protocol intact? |
| Inject an unknown frame | Does the protocol refuse a frame it has never confirmed? |
| Contradict one outcome | Does a single contradicting observation falsify a confirmed behavior? |
| Drop a confirmation | Does a dropped confirmation cause a misattributed outcome? |

Each challenge re-scores the confirmed protocol against rewritten held-out evidence and reports whether publication stays open or is blocked. Challenges are read-only: they never mutate stored metrics, the prepared capsule, 0G Storage, or the registry. The benign case is included deliberately so the gates demonstrate discrimination rather than blanket rejection.

## Verify A Passport Onchain

The Protocol Passport exposes **Verify onchain**, which reads the registry directly from the browser:

1. It ABI-encodes `getCapsule(bytes32,uint32)` for the capsule digest and version.
2. It sends one `eth_call` to the network's 0G RPC endpoint. No Blackbox Commons API is involved.
3. It decodes the returned struct and compares the encrypted Storage root, version, held-out accuracy, and unsafe-command rate against the passport, then re-checks the registry's own accuracy and unsafe-rate gates.

Any mismatch renders a failed check showing the onchain value next to the claimed value. `tests/e2e/onchain-verification.spec.ts` exercises this against the live Galileo record and asserts that a tampered Storage root, an inflated accuracy, and an unpublished digest are all rejected.

## Recover A Published Protocol

A rescued protocol must be readable again or the product is a write-only archive. After publishing, use **Recover and decrypt capsule**:

1. The API fetches the ciphertext envelope from 0G Storage and validates its digest against the published capsule.
2. The browser decrypts it with the AES key held in local storage under `blackbox-recovery-key:<digest>`.
3. The browser re-hashes the recovered plaintext and compares it to the anchored digest, then displays the recovered safe commands, confirmed transition count, and held-out accuracy.

If the recovery key is absent, recovery fails with an explicit message and no plaintext is produced. `tests/e2e/protocol-recovery.spec.ts` proves the successful round-trip, the missing-key refusal, and that the custody limitation is disclosed in the interface.

`PROTOCOL_CAPSULE_REGISTRY_ADDRESS` must point at the deployed registry before step 4 produces a real mainnet transaction.
Without that variable the API returns `registryConfigured: false` and the publish action stays disabled, so no placeholder transaction can be signed.

## 0G Mainnet Deployment

The registry is configured for 0G mainnet chain ID `16661` and `https://evmrpc.0g.ai`. A deployment is deliberately not included until the operator supplies a funded deployment key; no address or transaction link is fabricated.

Run [the Galileo rehearsal](./galileo-rehearsal.md) before this mainnet deployment. The rehearsal uses chain `16602`, the official faucet, a disposable wallet, and a separate testnet registry.

```bash
export PRIVATE_KEY=0x...
export ZERO_G_TARGET_CHAIN_ID=16661
cd contracts
forge script script/DeployProtocolCapsuleRegistry.s.sol:DeployProtocolCapsuleRegistry \
  --rpc-url https://evmrpc.0g.ai --private-key "$PRIVATE_KEY" --broadcast
```

The script reverts with `UnexpectedChain` unless `block.chainid` matches the explicit `ZERO_G_TARGET_CHAIN_ID` (`16661` here), so a misdirected deployment fails before broadcast.

Record the deployed address, deployment transaction, encrypted 0G Storage root, capsule digest, metrics, and publisher in the hackathon submission. Set `PROTOCOL_CAPSULE_REGISTRY_ADDRESS` in `.env` only after deployment.

After publication, verify the live registry record against the capsule that was prepared in the browser:

```bash
pnpm verify:live-capsule --capsule fixtures/published-capsule.json --version 1
```

The command reads only `ZERO_G_EVM_RPC_URL` and `PROTOCOL_CAPSULE_REGISTRY_ADDRESS`. It prints the on-chain digest, encrypted Storage root, version, quality metrics, publisher, timestamp, and registry explorer URL; it never requires, reads, or prints the Storage private key or browser recovery key.

## Real Storage and Compute

Copy `.env.example` to `.env`. Configure a funded 0G Storage signer and indexer URL. The concrete Storage client wraps the official `Indexer.upload(ZgFile, rpc, signer)` SDK path. The browser generates and retains the capsule AES recovery JWK locally before the API receives the ciphertext envelope. 0G Compute is optional; its Router response is strictly validated and never used as protocol truth.

## Synthetic Boundary

Only `Candlepin-2008` synthetic fixtures are supported. Do not attach actual controllers, raw customer traces, or hardware credentials.

## Attested 0G Compute Advisory

**Request Compute attestation** exercises the 0G Compute Router as a narrator over candidate transitions:

1. Only transition metadata is sent: identifiers, state labels, event keys, evidence counts, confidence, status, and command hex. Raw traces, capsule plaintext, and keys are never transmitted.
2. The prompt payload and the response are each hashed, so the exact advisory exchange is reproducible and tamper-evident.
3. Suggested probe commands are split into accepted and quarantined sets. A command with no human-confirmed transition behind it is quarantined and can never be probed or published.

Without `ZERO_G_COMPUTE_API_KEY` and `ZERO_G_COMPUTE_MODEL` the endpoint returns a deterministic fallback attestation labelled as such, so the demo never implies a Compute call that did not happen. `apps/api/src/services/compute-attestation.test.ts` and `tests/e2e/compute-attestation.spec.ts` prove the quarantine behaviour and that an attestation alone cannot unlock publication.

## Threshold Key Custody

**Split key into 2-of-3 shares** divides the AES recovery key using Shamir secret sharing over GF(256):

1. Any 2 holders can reconstruct the key; any 1 holder learns nothing about it.
2. Each share downloads as its own JSON file for out-of-band distribution. The app never transmits a share.
3. **Simulate lost holder** discards one share, reconstructs from the remaining two, decrypts the capsule, and re-hashes it against the anchored digest.

A threshold of 1 is rejected so no lone holder can unilaterally recover, and shares from different custody policies cannot be mixed. See `apps/web/src/lib/custody.test.ts` and `tests/e2e/threshold-custody.spec.ts`.
