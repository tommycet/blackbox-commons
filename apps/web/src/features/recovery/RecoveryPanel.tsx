import { AlertTriangle, ArchiveRestore, BadgeCheck, KeyRound } from "lucide-react";

export interface RecoveryOutcome {
  storageRoot: string;
  anchoredDigest: string;
  recomputedDigest: string;
  digestMatchesAnchor: boolean;
  safeCommandHexes: string[];
  confirmedTransitionCount: number;
  heldOutAccuracy: number;
}

export function RecoveryPanel({ available, keyPresent, outcome, pending, onRecover, status }: {
  available: boolean;
  keyPresent: boolean;
  outcome?: RecoveryOutcome;
  pending: boolean;
  onRecover: () => void;
  status?: string;
}) {
  return <section className="recovery" aria-label="Protocol recovery">
    <header><div><p>Protocol recovery</p><h2>Read the rescued protocol back out of 0G.</h2></div><span className="recovery__custody"><KeyRound size={15}/> {keyPresent ? "recovery key in this browser" : "no recovery key in this browser"}</span></header>
    <p className="recovery__lede">Recovery fetches the ciphertext envelope from 0G Storage, decrypts it locally with the browser-held AES key, then re-hashes the recovered plaintext and compares it against the digest anchored onchain. The API never sees the key or the plaintext.</p>
    <div className="recovery__actions">
      <button onClick={onRecover} disabled={!available || pending}><ArchiveRestore size={15}/> {pending ? "Fetching from 0G Storage…" : "Recover and decrypt capsule"}</button>
    </div>
    {!available && <p className="recovery__status">Publish an encrypted capsule to enable recovery.</p>}
    {status && <p className="recovery__status">{status}</p>}
    {outcome && <div className={outcome.digestMatchesAnchor ? "recovery__result recovery__result--ok" : "recovery__result recovery__result--bad"} role="region" aria-label="Recovery result">
      <p>{outcome.digestMatchesAnchor ? <><BadgeCheck size={16}/> Recovered plaintext re-hashes to the anchored digest.</> : <><AlertTriangle size={16}/> Recovered plaintext does not match the anchored digest.</>}</p>
      <dl>
        <div><dt>Anchored digest</dt><dd>{outcome.anchoredDigest.slice(0, 16)}…</dd></div>
        <div><dt>Recomputed digest</dt><dd>{outcome.recomputedDigest.slice(0, 16)}…</dd></div>
        <div><dt>Confirmed transitions</dt><dd>{outcome.confirmedTransitionCount}</dd></div>
        <div><dt>Held-out accuracy</dt><dd>{(outcome.heldOutAccuracy * 100).toFixed(0)}%</dd></div>
      </dl>
      <p className="recovery__commands">Recovered safe commands: {outcome.safeCommandHexes.length ? outcome.safeCommandHexes.map((command) => <code key={command}>{command}</code>) : "none"}</p>
    </div>}
    <p className="recovery__limitation"><AlertTriangle size={14}/> Deliberate limitation: the AES recovery key never leaves this browser. Clearing local storage or switching devices makes the capsule permanently unreadable, by design. Anyone can still verify onchain that the capsule exists and is untampered; only a key holder can read it back. Use threshold custody below to split the key across holders so one lost browser no longer destroys the protocol.</p>
  </section>;
}
