import { Ban, BrainCircuit, FileDigit, ShieldOff } from "lucide-react";
import type { ComputeAttestation } from "../../lib/api";

export function ComputePanel({ available, attestation, pending, onRequest, status }: {
  available: boolean;
  attestation?: ComputeAttestation;
  pending: boolean;
  onRequest: () => void;
  status?: string;
}) {
  return <section className="compute" aria-label="Compute attestation">
    <header><div><p>0G Compute advisory</p><h2>The model narrates. It never decides.</h2></div><span className="compute__badge"><ShieldOff size={15}/> non-authoritative by construction</span></header>
    <p className="compute__lede">0G Compute receives transition metadata only — never raw traces, capsule plaintext, or keys. Every response is hashed into an attestation, and any probe command it suggests without a human-confirmed transition behind it is quarantined and can never execute.</p>
    <div className="compute__actions">
      <button onClick={onRequest} disabled={!available || pending}><BrainCircuit size={15}/> {pending ? "Requesting attestation…" : "Request Compute attestation"}</button>
    </div>
    {!available && <p className="compute__status">Infer candidate transitions to enable a Compute attestation.</p>}
    {status && <p className="compute__status">{status}</p>}
    {attestation && <div className="compute__result" role="region" aria-label="Attestation result">
      <dl>
        <div><dt>Source</dt><dd>{attestation.source === "0g-compute" ? `0G Compute Router${attestation.model ? ` · ${attestation.model}` : ""}` : "deterministic fallback (no Compute credential)"}</dd></div>
        <div><dt><FileDigit size={13}/> Prompt digest</dt><dd>{attestation.promptDigest.slice(0, 16)}…</dd></div>
        <div><dt><FileDigit size={13}/> Response digest</dt><dd>{attestation.responseDigest.slice(0, 16)}…</dd></div>
        <div><dt>Influenced publication</dt><dd className="compute__never">never</dd></div>
      </dl>
      {attestation.explanations.length > 0 && <ul className="compute__explanations">{attestation.explanations.map((line) => <li key={line}>{line}</li>)}</ul>}
      <p className="compute__probes">Accepted probe suggestions: {attestation.suggestedProbes.length ? attestation.suggestedProbes.map((command) => <code key={command}>{command}</code>) : "none"}</p>
      {attestation.rejectedProbes.length > 0 && <p className="compute__rejected"><Ban size={14}/> Quarantined {attestation.rejectedProbes.length} unconfirmed suggestion{attestation.rejectedProbes.length === 1 ? "" : "s"}: {attestation.rejectedProbes.map((command) => <code key={command}>{command}</code>)}</p>}
    </div>}
  </section>;
}
