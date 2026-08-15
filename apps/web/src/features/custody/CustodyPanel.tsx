import { Users, Download, KeyRound, ShieldCheck, AlertTriangle } from "lucide-react";
import type { CustodyShare } from "../../lib/custody";

export function CustodyPanel({ available, shares, threshold, restored, pending, onSplit, onRestore, status }: {
  available: boolean;
  shares: CustodyShare[];
  threshold: number;
  restored?: { holders: number[]; digestMatchesAnchor: boolean };
  pending: boolean;
  onSplit: () => void;
  onRestore: (indices: number[]) => void;
  status?: string;
}) {
  const survivingSubset = shares.length >= threshold ? shares.slice(1, 1 + threshold).map((share) => share.index) : [];
  const download = (share: CustodyShare) => {
    const blob = new Blob([JSON.stringify({ schema: "blackbox-commons.custody-share/v1", ...share }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `custody-share-${share.index}-of-${share.totalShares}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };
  return <section className="custody" aria-label="Threshold key custody">
    <header><div><p>Threshold custody</p><h2>No single browser is a single point of failure.</h2></div><span className="custody__badge"><Users size={15}/> {shares.length ? `${threshold}-of-${shares.length}` : "not split"}</span></header>
    <p className="custody__lede">The AES recovery key is split with Shamir secret sharing in this browser. Any {threshold} holders can restore the protocol; any {threshold - 1} learn nothing. No share ever reaches the API, a contract, or 0G — sharing stays a human act.</p>
    <div className="custody__actions">
      <button onClick={onSplit} disabled={!available || pending}><KeyRound size={15}/> {pending ? "Splitting key…" : `Split key into ${threshold}-of-3 shares`}</button>
      {survivingSubset.length > 0 && <button className="custody__restore" onClick={() => onRestore(survivingSubset)}><ShieldCheck size={15}/> Simulate lost holder, restore from {threshold}</button>}
    </div>
    {!available && <p className="custody__status">Publish an encrypted capsule to enable threshold custody.</p>}
    {status && <p className="custody__status">{status}</p>}
    {shares.length > 0 && <ul className="custody__shares">
      {shares.map((share) => <li key={share.index}>
        <strong>Holder {share.index}</strong>
        <code>{share.payload.slice(0, 18)}…</code>
        <button onClick={() => download(share)} aria-label={`Download share ${share.index}`}><Download size={14}/></button>
      </li>)}
    </ul>}
    {restored && <div className={restored.digestMatchesAnchor ? "custody__restored custody__restored--ok" : "custody__restored custody__restored--bad"} role="region" aria-label="Custody restore result">
      {restored.digestMatchesAnchor
        ? <p><ShieldCheck size={16}/> Holders {restored.holders.join(" + ")} reconstructed the key and the recovered capsule re-hashes to the anchored digest.</p>
        : <p><AlertTriangle size={16}/> Reconstruction produced a capsule that does not match the anchored digest.</p>}
    </div>}
  </section>;
}
