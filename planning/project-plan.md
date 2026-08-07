# Veridict — Implementation Plan

## Project Summary
Veridict is the first implementation of ERC-8126 (AI Agent Verification) — a protocol that verifies AI agents and their content using decentralized computation, immutable storage, and on-chain attestations on 0G.

## Architecture Overview

```
                    ┌─────────────────────┐
                    │   Veridict Frontend  │ (Next.js)
                    │   - Verify media     │
                    │   - Agent leaderboard│
                    │   - Risk score display│
                    └────────┬────────────┘
                             │
                    ┌────────▼────────────┐
                    │  Veridict Backend    │ (Python FastAPI)
                    │  - Verification API   │
                    │  - Deepfake detection │
                    │  - C2PA parsing       │
                    └────────┬────────────┘
                             │
            ┌────────────────┼────────────────────┐
            │                │                    │
   ┌────────▼──────┐ ┌──────▼───────┐  ┌──────────▼──────────┐
   │ 0G Compute    │ │ 0G Storage   │  │ 0G Chain (Solidity) │
   │ (TEE inference)│ │ (proofs)     │  │ IERC8126.sol        │
   │ Deepfake model │ │ C2PA archive │  │ VerificationReg.sol │
   └────────────────┘ └─────────────┘  └─────────────────────┘
                                            │
                                   ┌────────▼────────┐
                                   │ ERC-8004         │
                                   │ IdentityRegistry │
                                   │ ReputationRegistry│
                                   └─────────────────┘
```

## Components to Build

### 1. Smart Contracts (Solidity)
- **VerificationRegistry.sol** — Main contract implementing IERC8126 interface
  - `verifyAgent(address agentId)` → runs verification layers
  - `getRiskScore(address agentId)` → returns 0-100
  - `getVerificationDetails(address agentId)` → returns all 5 layer scores
  - `AgentVerified` event with proof IDs
  - Integration with ERC-8004 registries (existing on 0G mainnet)
- **AgenticIDIntegration.sol** — ERC-7857 compatible attestation layer

### 2. Python Verifier Service (FastAPI)
- **MCV Layer** — Media Content Verification
  - Deepfake detection via 0G Compute Router API
  - C2PA manifest extraction + validation
  - Watermark/steganography detection
- **ETV Layer** — Ethereum Token Verification
  - Smart contract bytecode analysis
  - OWASP SCSVS checks
- **WAV Layer** — Web Application Verification
  - HTTPS endpoint reachable
  - SSL validity check
- **WV Layer** — Wallet Verification
  - Transaction history scan
  - Threat intel database check
- **0G Storage** — upload encrypted verification reports
- **0G Chain** — post attestations on-chain

### 3. Frontend (Next.js)
- **Verify Page** — paste media URL or agent address → see real-time verification
- **Dashboard** — leaderboard of all verified agents + their risk scores
- **Agent Profile** — detailed view of each agent's 5-layer verification breakdown
- **Certificate Display** — visual verification certificate with on-chain proof hash

### 4. 0G Integration Details
- **0G Chain**: Deploy contracts on Galileo Testnet (Chain ID 16602, RPC: https://evmrpc-testnet.0g.ai)
- **0G Compute**: Use Router API (https://router-api.0g.ai/v1) for deepfake detection model inference
- **0G Storage**: Upload encrypted verification proofs + C2PA manifests via TypeScript SDK
- **Agentic ID / ERC-7857**: Create verifier as Agentic ID; verified agents get risk score attestations
- **ERC-8004**: Read/write to existing IdentityRegistry on 0G

## Build Phases (for waves)

### Phase 1 (Wave 2/3 — MVP)
1. Smart contracts: VerificationRegistry.sol with basic verification interface
2. Python verifier service: MCV layer only (deepfake detection)
3. Frontend: verify page (upload media → get detection result + on-chain attestation)
4. Deploy to Galileo testnet
5. 0G Compute integration for deepfake model

### Phase 2 (Wave 4 — Full ERC-8126)
1. All 5 verification layers (ETV, MCV, SCV, WAV, WV)
2. ERC-8004 integration (read agent registry, write attestations)
3. Agent leaderboard dashboard
4. 0G Storage for verification report archival

### Phase 3 (Wave 5 — Polish)
1. Agentic ID (ERC-7857) integration
2. Browser extension for on-chain label verification
3. EU AI Act Article 50 compliance certificate generation
4. Mainnet deployment
5. Demo video

## Technical Stack
- **Smart Contracts**: Solidity ^0.8.24, Foundry
- **Backend**: Python 3.12, FastAPI, httpx
- **Frontend**: Next.js 14, TypeScript, Tailwind
- **0G SDK**: @0gfoundation/0g-storage-ts-sdk, @0gfoundation/0g-compute-ts-sdk
- **Chain**: ethers.js v6, viem
- **Deepfake Detection**: 0G Compute Router API with vision model

## Key Contract Addresses (Galileo Testnet)
- RPC: https://evmrpc-testnet.0g.ai
- Chain ID: 16602
- Block Explorer: https://chainscan-galileo.0g.ai
- Faucet: https://faucet.0g.ai
- 0G Storage Flow: 0x22E03a6A89B950F1c82ec5e74F8eCa321a105296
- 0G Storage KV: 0x00A9E9604b0538e06b268Fb297Df333337f9593b
- 0G DA: 0xE75A073dA5bb7b0eC622170Fd268f35E675a957B
- ERC-8004 IdentityRegistry (mainnet): 0x8004A169FB4a3325136EB29fA0ceB6D2e539a432
- ERC-8004 ReputationRegistry (mainnet): 0x8004BAa17C55a88189AE136b182e5fdA19dE9b63
