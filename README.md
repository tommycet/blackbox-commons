# Blackbox Commons

**Turn a black-box legacy controller trace into a human-confirmed, encrypted protocol capsule.**

Blackbox Commons is built for the 0G Bridge Buildathon. The demo uses a deterministic synthetic `Candlepin-2008` controller: technicians inspect opaque frames, label physical outcomes, explicitly confirm inferred transitions, and only then prepare a publishable capsule.

## What Is Real

- Deterministic synthetic controller, protocol inference, review ledger, and publish gates.
- AES-256-GCM encrypted capsule envelopes, canonical SHA-256 digests, and 0G Storage adapter.
- 0G Chain registry contract with local Foundry tests.
- 0G Compute Router adapter with metadata-only input and deterministic failure fallback.
- React technician workspace, Fastify API, offline fake storage/registry integration tests.

## What Requires Operator Credentials

- A funded 0G mainnet signer to upload encrypted evidence and deploy/publish the registry transaction.
- A 0G Compute Router API key for optional explanations.

No real hardware support, firmware flashing, marketplace, or generic agent loop is included.

See `docs/architecture.md` and `docs/reproduction.md` for system boundaries, verification, and the mainnet evidence checklist.
