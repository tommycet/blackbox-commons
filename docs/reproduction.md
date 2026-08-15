# Reproduction and Submission Evidence

## Local Run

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
pnpm --filter @blackbox/api start

# terminal 2
pnpm --filter @blackbox/web dev
```

The Vite development server proxies `/projects` to the API. For separate browser/API deployments, set `VITE_API_BASE_URL` to the API origin.

## 0G Mainnet Deployment

The registry is configured for 0G mainnet chain ID `16661` and `https://evmrpc.0g.ai`. A deployment is deliberately not included until the operator supplies a funded deployment key; no address or transaction link is fabricated.

```bash
export PRIVATE_KEY=0x...
cd contracts
forge script script/DeployProtocolCapsuleRegistry.s.sol:DeployProtocolCapsuleRegistry \
  --rpc-url https://evmrpc.0g.ai --broadcast --verify
```

Record the deployed address, deployment transaction, encrypted 0G Storage root, capsule digest, metrics, and publisher in the hackathon submission. Set `PROTOCOL_CAPSULE_REGISTRY_ADDRESS` in `.env` only after deployment.

## Real Storage and Compute

Copy `.env.example` to `.env`. Configure a funded 0G Storage signer and indexer URL. The concrete Storage client wraps the official `Indexer.upload(ZgFile, rpc, signer)` SDK path. The browser generates and retains the capsule AES recovery JWK locally before the API receives the ciphertext envelope. 0G Compute is optional; its Router response is strictly validated and never used as protocol truth.

## Synthetic Boundary

Only `Candlepin-2008` synthetic fixtures are supported. Do not attach actual controllers, raw customer traces, or hardware credentials.
