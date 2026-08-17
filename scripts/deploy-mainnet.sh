#!/usr/bin/env bash
# One-command 0G mainnet deployment for Blackbox Commons.
# Deploys ProtocolCapsuleRegistry + CapsuleAgentRegistry (ERC-7857 Agentic ID),
# verifies both, and prints the addresses + env lines for the production API.
#
# Requires: PRIVATE_KEY (funded 0G mainnet wallet) in the environment or .env.
set -euo pipefail

cd "$(dirname "$0")/.."

MAINNET_RPC="https://evmrpc.0g.ai"
MAINNET_CHAIN_ID=16661
EXPLORER="https://chainscan.0g.ai"

# Load .env if present (never overrides an exported PRIVATE_KEY).
if [[ -f .env ]]; then set -a; source .env; set +a; fi

if [[ -z "${PRIVATE_KEY:-}" ]]; then
  echo "ERROR: PRIVATE_KEY is not set. Export a funded 0G mainnet private key first." >&2
  echo "  export PRIVATE_KEY=0x..." >&2
  exit 1
fi

DEPLOYER=$(cast wallet address --private-key "$PRIVATE_KEY")
echo "Deployer: $DEPLOYER"

BALANCE=$(cast balance "$DEPLOYER" --rpc-url "$MAINNET_RPC" --ether)
echo "Mainnet balance: $BALANCE 0G"

CHAIN_ID=$(cast chain-id --rpc-url "$MAINNET_RPC")
if [[ "$CHAIN_ID" != "$MAINNET_CHAIN_ID" ]]; then
  echo "ERROR: RPC reports chain $CHAIN_ID, expected $MAINNET_CHAIN_ID." >&2
  exit 1
fi

cd contracts

extract_address() {
  # $1 = broadcast JSON file; print the first deployed contract address.
  python3 - "$1" << 'PY'
import json, sys
data = json.load(open(sys.argv[1]))
txs = data.get("transactions", [])
for tx in txs:
    if tx.get("transactionType") == "CREATE" and tx.get("contractAddress"):
        print(tx["contractAddress"])
        break
PY
}

echo ""
echo "==> Deploying ProtocolCapsuleRegistry..."
ZERO_G_TARGET_CHAIN_ID=$MAINNET_CHAIN_ID forge script \
  script/DeployProtocolCapsuleRegistry.s.sol:DeployProtocolCapsuleRegistry \
  --rpc-url "$MAINNET_RPC" \
  --private-key "$PRIVATE_KEY" \
  --broadcast \
  --slow

REGISTRY_ADDRESS=$(extract_address broadcast/DeployProtocolCapsuleRegistry.s.sol/16661/run-latest.json)
if [[ -z "$REGISTRY_ADDRESS" ]]; then
  echo "ERROR: could not extract ProtocolCapsuleRegistry address from broadcast output." >&2
  exit 1
fi
echo "ProtocolCapsuleRegistry deployed at: $REGISTRY_ADDRESS"

echo ""
echo "==> Deploying CapsuleAgentRegistry (ERC-7857 Agentic ID)..."
ZERO_G_TARGET_CHAIN_ID=$MAINNET_CHAIN_ID \
PROTOCOL_CAPSULE_REGISTRY_ADDRESS="$REGISTRY_ADDRESS" forge script \
  script/DeployCapsuleAgentRegistry.s.sol:DeployCapsuleAgentRegistry \
  --rpc-url "$MAINNET_RPC" \
  --private-key "$PRIVATE_KEY" \
  --broadcast \
  --slow

AGENT_ADDRESS=$(extract_address broadcast/DeployCapsuleAgentRegistry.s.sol/16661/run-latest.json)
if [[ -z "$AGENT_ADDRESS" ]]; then
  echo "ERROR: could not extract CapsuleAgentRegistry address from broadcast output." >&2
  exit 1
fi
echo "CapsuleAgentRegistry deployed at: $AGENT_ADDRESS"

echo ""
echo "==> Verifying deployed bytecode..."
REG_CODE=$(cast code "$REGISTRY_ADDRESS" --rpc-url "$MAINNET_RPC")
AGENT_CODE=$(cast code "$AGENT_ADDRESS" --rpc-url "$MAINNET_RPC")
[[ "$REG_CODE" != "0x" ]] || { echo "ERROR: registry has no code" >&2; exit 1; }
[[ "$AGENT_CODE" != "0x" ]] || { echo "ERROR: agent registry has no code" >&2; exit 1; }
echo "Both contracts have deployed bytecode."

echo ""
echo "==================== DEPLOYMENT COMPLETE ===================="
echo "ProtocolCapsuleRegistry: $REGISTRY_ADDRESS"
echo "  $EXPLORER/address/$REGISTRY_ADDRESS"
echo "CapsuleAgentRegistry:    $AGENT_ADDRESS"
echo "  $EXPLORER/address/$AGENT_ADDRESS"
echo ""
echo "Add to .env, then run 'pnpm preflight:production':"
echo "  PROTOCOL_CAPSULE_REGISTRY_ADDRESS=$REGISTRY_ADDRESS"
echo "  CAPSULE_AGENT_REGISTRY_ADDRESS=$AGENT_ADDRESS"
echo "=============================================================="
