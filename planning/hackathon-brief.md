# 0G Bridge by AKINDO — Hackathon Brief

## Event
- **Name:** 0G Bridge by AKINDO
- **URL:** https://app.akindo.io/wave-hacks/Z4MlX4vreI72ol6pd
- **Type:** 10-week, 5-Wave Buildathon (not a traditional hackathon)
- **Prize:** $50,000 in 0G Credits (distributed across 5 waves)
- **Wave Allocation:** W1 $5K (10%), W2 $7.5K (15%), W3 $15K (30%), W4 $10K (20%), W5 $12.5K (25%)
- **Current State:** Wave 2, 41 submissions (21 in Wave 2, 29 in Wave 1)
- **Demo Day:** Token2049 Singapore, October 2026

## What is 0G?
0G is the first decentralized AI Layer 1 blockchain. It orchestrates hardware (storage, compute) and software (data, models) for AI workloads at scale. Modular architecture with independent services.

## 0G Components (use one or combine)
1. **0G Chain** — Fast EVM-compatible L1 for AI-native smart contracts. 11K TPS per shard. Full Solidity compatibility.
2. **0G Compute Network** — Decentralized GPU marketplace (inference, fine-tuning). 90% cheaper than cloud. Pay-per-use. OpenAI-compatible router at `https://router-api.0g.ai/v1`.
3. **0G Storage** — Decentralized storage for AI. Petabyte-scale. Dual-layer (Log/immutable + Key-Value/mutable). 95% cheaper than AWS. Encryption (AES-256, ECIES). TypeScript + Go SDKs.
4. **Agentic ID (ERC-7857)** — NFT standard for AI agents. Encrypted metadata, secure transfer, dynamic AI assets. ERC-8004 compatible (Trustless Agent standard). TEE-based oracle transfers.
5. **0G Pay** — Onchain payment for AI agents, microtransactions.
6. **0G DA** — Infinitely scalable data availability.

## Suggested Areas (open-ended, no fixed tracks)
1. **Autonomous Agents** — Agent infrastructure, multi-agent systems, AI-powered DAOs, agent wallets, Agentic IDs
2. **AI Safety & Trust** — Deepfake detection, content verification, fraud detection, compliance
3. **DeFi + AI** — Credit for AI agents, AI-driven trading, neobanks, on-chain financial intelligence
4. **Data & Model Markets** — Decentralized training data, model marketplaces, verifiable compute, on-chain data markets
5. **Consumer AI** — Games with AI NPCs, dynamic NFTs, decentralized content
6. **Dev Tools** — SDKs, analytics dashboards, deployment tools, testing frameworks

## Judging Criteria (actual AKINDO system)
- **Progress & Momentum (40%)** — Meaningful advancement this Wave
- **0G Integration (30%)** — Depth/quality of 0G stack usage (Chain, Compute, Storage, Agentic ID, 0G Pay)
- **Technical Quality & Execution (20%)** — Code quality, architecture, security, completeness
- **Traction & Communication (10%)** — Real usage, docs, demo clarity, public updates

## Submission Requirements
1. Project info (what it does, problem solved, 0G components used)
2. Code repository (GitHub)
3. 0G Integration proof (Wave 3+ requires mainnet for Chain; Compute/DA can stay testnet)
4. Demo video
5. Documentation
6. Public X post with hashtags and tags
7. Optional: presentation deck, testnet/mainnet links, testimonials

## Eligibility
- Global, solo or teams up to 6
- Brand-new projects, early MVPs, or existing prototypes
- Wave 3 onwards requires mainnet for 0G Chain
- One team per Wave per participant

## Existing Submissions (from submissions page)
- ChainScribe
- 0x-Aegis
- 0G Guardian Onchain AI Security Audit Agent
- cognivern
- diversifi
- Aevum
- AILisency
- 0gSignal
- Lumen
- Dương Nguyễn Ngọc
- (31 more across paginated pages)

## Key Technology Details
- **Storage SDK:** `@0gfoundation/0g-storage-ts-sdk` (npm), Go client available
- **Compute Router:** `https://router-api.0g.ai/v1` (OpenAI-compatible API)
- **Compute SDK:** `@0gfoundation/0g-compute-ts-sdk`
- **Agentic ID:** ERC-7857, GitHub: `https://github.com/0gfoundation/0g-agent-nft/tree/eip-7857-draft`
- **Testnet Faucet:** https://faucet.0g.ai/
- **Testnet RPC:** `https://evmrpc-testnet.0g.ai`
- **Storage Indexer (testnet turbo):** `https://indexer-storage-testnet-turbo.0g.ai`
