# 20-Subagent Research Debate Plan

## Team A: Web Search + Fetch (10 subagents)
Each uses web_search + web_extract to gather info from the web.

1. **A1: Decentralized AI Agent Infrastructure** — Survey current agent infra projects, gaps, what's missing
2. **A2: Deepfake/AI Content Verification** — Current tech, real-world pain, blockchain approaches
3. **A3: AI Safety & Guardrails on-chain** — Verification mechanisms, fraud detection, compliance
4. **A4: DeFi + AI Integration Trends** — AI-driven trading, credit for agents, neobanks
5. **A5: Decentralized Model Marketplaces** — Current platforms, gaps, what's needed
6. **A6: AI Agent Identity & ERC-7857 ecosystem** — Who's building, what use cases, gaps
7. **A7: Consumer AI x Web3 apps** — Games with AI NPCs, dynamic NFTs, what's trending
8. **A8: Existing 0G Bridge Submissions Analysis** — What competitors built, gaps
9. **A9: YC/HN/AI trending problems** — Real pain points in AI needing solutions
10. **A10: Developer tools for AI/0G ecosystem** — SDKs, dashboards, testing frameworks, gaps

## Team B: last30days Skill (10 subagents)
Each runs the last30days script to find recent trends across Reddit/HN/GitHub/Polymarket.

11. **B1: AI deepfake detection trending** — Recent discussions on Reddit/HN about AI content verification
12. **B2: Decentralized AI compute/tools** — Recent interest in decentralized GPU, AI marketplaces
13. **B3: AI agent ownership/trading** — Recent discussions about buying/selling AI agents
14. **B4: AI safety incidents & trust** — Recent incidents, discussions about trust in AI
15. **B5: AI fraud detection blockchain** — Recent discussions at intersection of AI fraud + crypto
16. **B6: AI agent DAOs/governance** — Recent discussions about AI in governance
17. **B7: On-chain AI data markets** — Recent discussions about decentralized data/training data
18. **B8: Consumer AI x blockchain** — Recent interest in AI gaming, NFTs, content
19. **B9: Developer tooling gaps** — Recent complaints/discussions about building AI on-chain
20. **B10: ERC-7857 / NFT AI standards** — Recent discussions about AI NFT standards, adoption

## Execution: Sequential (max_concurrent_children=1)
Each subagent writes findings to /root/0g-bridge-hackathon/research/A1.md through B10.md
