import { Bot, ExternalLink, Fingerprint } from "lucide-react";

export interface AgentMintResult {
  tokenId?: number;
  mintTxHash: string;
  explorerUrl: string;
}

export function AgentPanel({ available, minted, pending, onMint, status }: {
  available: boolean;
  minted?: AgentMintResult;
  pending: boolean;
  onMint: () => void;
  status?: string;
}) {
  return <section className="agent" aria-label="Agentic ID">
    <header><div><p>0G Agentic ID · ERC-7857</p><h2>The recovered protocol is an agent.</h2></div><span className="agent__badge"><Fingerprint size={15}/> encrypted intelligence onchain</span></header>
    <p className="agent__lede">A published capsule is more than data: it is an executable recovered protocol. Tokenizing it as an ERC-7857 Agentic ID binds the encrypted intelligence (0G Storage root) and its quality-gated anchor (0G Chain digest) to a transferable, licensable agent. Only the capsule's onchain publisher can mint; usage can be licensed without transferring ownership.</p>
    <div className="agent__actions">
      <button onClick={onMint} disabled={!available || pending || Boolean(minted)}><Bot size={15}/> {pending ? "Minting Agentic ID…" : minted ? "Agentic ID minted" : "Mint Agentic ID"}</button>
    </div>
    {!available && <p className="agent__status">Publish the capsule on 0G Chain to unlock Agentic ID minting.</p>}
    {status && <p className="agent__status">{status}</p>}
    {minted && <div className="agent__result" role="region" aria-label="Agentic ID result">
      <dl>
        {minted.tokenId !== undefined && <div><dt>Token ID</dt><dd>#{minted.tokenId}</dd></div>}
        <div><dt>Mint transaction</dt><dd>{minted.mintTxHash.slice(0, 18)}…</dd></div>
      </dl>
      <a className="agent__explorer" href={minted.explorerUrl} target="_blank" rel="noreferrer"><ExternalLink size={13}/> View mint on Chainscan</a>
    </div>}
  </section>;
}
