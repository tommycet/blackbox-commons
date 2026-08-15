# Galileo Testnet Rehearsal

Run this once before using a mainnet key. Galileo is 0G's public testnet: chain ID `16602`, RPC `https://evmrpc-testnet.0g.ai`, Storage Turbo indexer `https://indexer-storage-testnet-turbo.0g.ai`, and explorer `https://chainscan-galileo.0g.ai`.

## 1. Create And Fund A Test Wallet

Create a disposable EVM wallet with a wallet application or:

```bash
cast wallet new
```

Keep the printed private key private. Import its address into your wallet and request test tokens from the [official 0G faucet](https://faucet.0g.ai) or the [Google Cloud Galileo faucet](https://cloud.google.com/application/web3/faucet/0g/galileo). Official 0G documentation states a limit of `0.1 0G` per wallet per day.

Confirm the wallet and network before deployment:

```bash
export PRIVATE_KEY=0x...
export GALILEO_RPC_URL=https://evmrpc-testnet.0g.ai
cast wallet address --private-key "$PRIVATE_KEY"
cast balance "$(cast wallet address --private-key "$PRIVATE_KEY")" --rpc-url "$GALILEO_RPC_URL"
```

## 2. Deploy The Test Registry

The deploy script refuses an unselected or mismatched chain. It only permits explicit Galileo (`16602`) or mainnet (`16661`) targets.

```bash
export ZERO_G_TARGET_CHAIN_ID=16602
cd contracts
forge script script/DeployProtocolCapsuleRegistry.s.sol:DeployProtocolCapsuleRegistry \
  --rpc-url https://evmrpc-testnet.0g.ai \
  --private-key "$PRIVATE_KEY" \
  --broadcast
```

Record the deployed address and transaction URL from `https://chainscan-galileo.0g.ai`.

## 3. Configure The Rehearsal API

```bash
cd ..
cp .env.galileo.example .env
```

Set `ZERO_G_STORAGE_PRIVATE_KEY` to the funded test wallet private key and `PROTOCOL_CAPSULE_REGISTRY_ADDRESS` to the deployed registry. `ZERO_G_EVM_RPC_URL` and `ZERO_G_STORAGE_INDEXER_URL` are already set to official Galileo endpoints.

Run the fail-closed preflight, then start the API:

```bash
pnpm preflight:production
pnpm --filter @blackbox/api start
```

The preflight verifies chain `16602`, deployed registry bytecode, and a non-zero signer balance before accepting a real Storage upload.

## 4. Publish And Verify

Start the web application, connect the same Galileo wallet, create the synthetic project, confirm four transitions, prepare the encrypted capsule, and publish. The wallet is switched to chain `16602`; the API only uploads the ciphertext envelope.

Export the prepared capsule JSON from the browser workflow or save the API response as `capsule.json`, then verify the on-chain record:

```bash
pnpm verify:live-capsule --capsule capsule.json --version 1
```

The verifier checks the canonical capsule digest, encrypted Storage root, version, held-out accuracy, unsafe-command rate, publisher, registry bytecode, and Galileo chain ID. It prints a Galileo Chainscan address URL.

## 5. Promote To Mainnet

Use a separate funded mainnet wallet. Replace `.env` with `.env.example`, set `ZERO_G_NETWORK=mainnet`, use the mainnet Storage Turbo indexer and RPC already present in the template, deploy with `ZERO_G_TARGET_CHAIN_ID=16661`, then repeat the preflight and publication flow. Testnet addresses and Storage roots must not be presented as mainnet evidence.

## Sources

## Completed Rehearsal Evidence

A full rehearsal was executed on Galileo with a disposable faucet-funded wallet.

| Item | Value |
| --- | --- |
| Network | 0G Galileo Testnet, chain ID `16602` |
| Registry contract | `0x024a526c3bDb22219545589d20ed343435EF22e6` |
| Registry deployment tx | `0x71816ad2e1fd47f80d5822fdb2bf72b1ba45f3726b2339e11a4cb330cc68e701` |
| Encrypted Storage root | `0x7bba43ac645120c0a7dea8234f4a092da3e4cdc93acd92b1a50b361ad4af0b8d` |
| Storage upload tx | `0x1e6690a402a1490033cccd0baba15aeb3037f31418cd68a5a15b8a0d5ccd74a4` |
| Capsule digest | `0d2c047adde9ab3585cc4f28a91f72da1b28cc1fa45b6afb14eb5a7e36218418` |
| `publishCapsule` tx | `0x0579097b0634b8adc7c67e2b194d974721216e12192316b4965f103b59955eab` |
| Publisher | `0x62145D5D28A9838cbE8384B6324b9Cc7AC3d948e` |
| Held-out accuracy | `1.0` |
| Unsafe-command rate | `0` |
| Confirmed transitions | `4` |

Explorer links: [registry](https://chainscan-galileo.0g.ai/address/0x024a526c3bDb22219545589d20ed343435EF22e6), [publication tx](https://chainscan-galileo.0g.ai/tx/0x0579097b0634b8adc7c67e2b194d974721216e12192316b4965f103b59955eab).

`pnpm verify:live-capsule` reproduced the digest, Storage root, version, metrics, publisher, and chain ID `16602` directly from the deployed registry. These are testnet values and must not be presented as mainnet evidence.


- [0G Galileo Testnet overview](https://docs.0g.ai/developer-hub/testnet/testnet-overview)
- [0G Storage SDK](https://docs.0g.ai/developer-hub/building-on-0g/storage/sdk)
- [Deploy contracts on 0G](https://docs.0g.ai/developer-hub/building-on-0g/contracts-on-0g/deploy-contracts)
- [0G Mainnet overview](https://docs.0g.ai/developer-hub/mainnet/mainnet-overview)
