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

## Publication Gates

- Held-out accuracy: at least `0.80`.
- Unsafe-command rate: exactly `0`.
- Human-confirmed transition IDs: at least `4` distinct IDs.
- Safe command set: derived solely from confirmed transitions.

The browser workspace is a technician bench, not a generic agent interface: trace evidence, transition review, safe probe state, and publication quality gates remain in one task flow.
