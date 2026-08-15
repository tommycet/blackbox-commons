import { useState } from "react";
import type { CandidateTransition, TraceEvent } from "@blackbox/protocol-core";
import { Activity, Database, ShieldCheck } from "lucide-react";
import { TransitionReview } from "../inference/TransitionReview";
import { TraceTimeline } from "../traces/TraceTimeline";
import { ProbeRunner } from "../probes/ProbeRunner";
import { PublicationPanel } from "../publication/PublicationPanel";
import { api } from "../../lib/api";
import { encryptCapsuleClient } from "../../lib/crypto";
import { chainscanUrl, submitInjectedTransaction } from "../../lib/chain";

const outcomes = ["ball_entered", "pins_set", "cycle_complete", "foul"] as const;
const trace: TraceEvent[] = outcomes.flatMap((observation, index) => [
  { id: `tx${index + 1}`, sessionId: "demo", atMs: index * 200, direction: "tx" as const, payloadHex: `0${index + 1}0200` },
  { id: `obs${index + 1}`, sessionId: "demo", atMs: index * 200 + 100, direction: "observation" as const, payloadHex: `f${index + 1}0200`, observation },
]);

export function ProjectWorkspace() {
  const [transitions, setTransitions] = useState<CandidateTransition[]>([]);
  const [projectId, setProjectId] = useState<string>();
  const [metrics, setMetrics] = useState({ heldOutAccuracy: 0, unsafeCommandRate: 0 });
  const [apiStatus, setApiStatus] = useState("Create a synthetic project to begin.");
  const [publicationStatus, setPublicationStatus] = useState<string>();
  const [transaction, setTransaction] = useState<{ chainId: number; to: string; data: string; value?: string }>();
  const [probeStatus, setProbeStatus] = useState<string>();
  const confirmed = transitions.filter((transition) => transition.status === "confirmed");
  const safe = confirmed.flatMap((transition) => transition.commandHex ? [transition.commandHex] : []);

  const startProject = async () => {
    try {
      const project = await api.createProject();
      await api.importTrace(project.id, trace);
      const inferred = await api.infer(project.id);
      setProjectId(project.id);
      setTransitions(inferred.transitions as CandidateTransition[]);
      setApiStatus(`Project ${project.id} imported; ${inferred.transitions.length} candidates inferred.`);
    } catch { setApiStatus("API unavailable; start the API before creating a project."); }
  };
  const review = async (transition: CandidateTransition, status: "confirmed" | "rejected") => {
    if (!projectId) return setApiStatus("Create a project before recording a review.");
    try {
      await api.review(projectId, transition.id, status === "confirmed" ? "approve" : "reject");
      const next = transitions.map((item) => item.id === transition.id ? { ...item, status } : item);
      setTransitions(next);
      if (next.filter((item) => item.status === "confirmed").length === 4) setMetrics(await api.evaluate(projectId, trace));
    } catch { setApiStatus("Review could not be persisted."); }
  };
  const publish = async () => {
    if (!projectId) return setPublicationStatus("Create a project before preparing publication.");
    try {
      const prepared = await api.preparePublication(projectId);
      const encrypted = await encryptCapsuleClient(prepared.capsule);
      localStorage.setItem(`blackbox-recovery-key:${prepared.digest}`, JSON.stringify(encrypted.recoveryKeyJwk));
      const result = await api.publishEnvelope(projectId, prepared.capsule, encrypted.envelope);
      setTransaction(result.transaction);
      setPublicationStatus(`Encrypted capsule stored at ${result.storageRoot}. Recovery key stays in this browser.`);
    } catch (error) { setPublicationStatus(error instanceof Error ? error.message : "Publication preparation failed"); }
  };
  const publishOnChain = async () => {
    if (!projectId || !transaction) return setPublicationStatus("Prepare an encrypted capsule before publishing.");
    try {
      const txHash = await submitInjectedTransaction(transaction);
      await api.recordReceipt(projectId, txHash);
      setPublicationStatus(`Published on 0G mainnet: ${chainscanUrl(txHash)}`);
    } catch (error) { setPublicationStatus(error instanceof Error ? error.message : "Wallet publication failed"); }
  };
  const runProbe = async (commandHex: string) => {
    if (!projectId) return setProbeStatus("Create a project before running a probe.");
    try {
      await api.runProbe(projectId, commandHex);
      setProbeStatus(`Probe ${commandHex} accepted as a confirmed safe command.`);
    } catch (error) { setProbeStatus(error instanceof Error ? error.message : "Probe rejected"); }
  };
  return <main className="workspace"><header className="topbar"><div className="brand"><Activity size={19}/><span>Blackbox Commons</span><small>Candlepin-2008</small></div><div className="session"><Database size={16}/><span>{projectId ?? "synthetic session · 42"}</span></div></header><section className="heading"><div><p>Protocol archaeology</p><h1>Review the evidence, then publish the protocol.</h1></div><div className="integrity"><ShieldCheck size={18}/><span>Synthetic-only workspace</span></div></section><div className="api-strip"><span>{apiStatus}</span><button onClick={startProject}>Create project</button></div><section className="workgrid"><div className="trace-panel"><header><span>Signal trace</span><b>{trace.length} events</b></header><TraceTimeline events={trace}/><ProbeRunner safeCommands={safe} onProbe={runProbe} status={probeStatus}/></div><div className="review-panel"><header><span>Inferred transitions</span><b>{confirmed.length} confirmed</b></header><div className="transitions">{transitions.map((transition) => <TransitionReview key={transition.id} transition={transition} onReview={({ status }) => review(transition, status)}/>)}</div><PublicationPanel confirmed={confirmed.length} accuracy={metrics.heldOutAccuracy} unsafeRate={metrics.unsafeCommandRate} onPrepare={publish} onPublish={publishOnChain} canPublish={Boolean(transaction)} status={publicationStatus}/></div></section></main>;
}
