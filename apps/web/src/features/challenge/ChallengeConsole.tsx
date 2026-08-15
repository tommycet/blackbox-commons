import { AlertTriangle, ShieldCheck, Swords } from "lucide-react";
import type { ChallengeKind, ChallengeResult } from "@blackbox/protocol-core";

const CHALLENGE_LABELS: Record<ChallengeKind, string> = {
  "benign-retransmit": "Duplicate a response",
  "unknown-command": "Inject an unknown frame",
  "contradicting-outcome": "Contradict one outcome",
  "dropped-confirmation": "Drop a confirmation",
};

const CHALLENGE_ORDER: ChallengeKind[] = ["benign-retransmit", "unknown-command", "contradicting-outcome", "dropped-confirmation"];

export function ChallengeConsole({ enabled, results, pending, onChallenge, status }: {
  enabled: boolean;
  results: ChallengeResult[];
  pending?: ChallengeKind;
  onChallenge: (kind: ChallengeKind) => void;
  status?: string;
}) {
  return <section className="challenge" aria-label="Falsification console">
    <header><div><p>Falsification console</p><h2>Try to break the protocol before it ships.</h2></div><span className="challenge__hint"><Swords size={15}/> read-only counterfactuals</span></header>
    <p className="challenge__lede">Each button rewrites the held-out evidence and re-scores the confirmed protocol. Nothing is persisted, so a published capsule can never inherit a challenged result.</p>
    <div className="challenge__actions">
      {CHALLENGE_ORDER.map((kind) => <button key={kind} disabled={!enabled || Boolean(pending)} onClick={() => onChallenge(kind)}>{pending === kind ? "Running…" : CHALLENGE_LABELS[kind]}</button>)}
    </div>
    {!enabled && <p className="challenge__status">Confirm at least one transition to enable challenges.</p>}
    {status && <p className="challenge__status">{status}</p>}
    {results.length > 0 && <ul className="challenge__results">
      {results.map((result) => <li key={result.kind} className={`challenge__result challenge__result--${result.verdict}`}>
        {result.verdict === "survived" ? <ShieldCheck size={17}/> : <AlertTriangle size={17}/>}
        <div>
          <strong>{result.question}</strong>
          <span>{result.reason}</span>
          <small>{(result.heldOutAccuracy * 100).toFixed(0)}% accuracy · {(result.unsafeCommandRate * 100).toFixed(0)}% unsafe · {result.challengedEventCount} events{result.falsifiedTransitionIds.length ? ` · falsified ${result.falsifiedTransitionIds.length}` : ""}</small>
        </div>
        <b>{result.verdict === "survived" ? "Gates hold" : "Publication blocked"}</b>
      </li>)}
    </ul>}
  </section>;
}
