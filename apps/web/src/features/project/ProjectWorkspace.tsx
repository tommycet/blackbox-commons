import { useState } from "react";
import type { CandidateTransition, ChallengeKind, ChallengeResult, TraceEvent } from "@blackbox/protocol-core";
import { Activity, Database, ShieldCheck } from "lucide-react";
import { TransitionReview } from "../inference/TransitionReview";
import { TraceTimeline } from "../traces/TraceTimeline";
import { ProbeRunner } from "../probes/ProbeRunner";
import { PublicationPanel } from "../publication/PublicationPanel";
import { ProtocolPassport, type ProtocolPassportData } from "../publication/ProtocolPassport";
import { ChallengeConsole } from "../challenge/ChallengeConsole";
import { RecoveryPanel, type RecoveryOutcome } from "../recovery/RecoveryPanel";
import { ComputePanel } from "../compute/ComputePanel";
import { CustodyPanel } from "../custody/CustodyPanel";
import { AgentPanel, type AgentMintResult } from "../agents/AgentPanel";
import { api, type ComputeAttestation } from "../../lib/api";
import { decryptCapsuleClient, encryptCapsuleClient } from "../../lib/crypto";
import { combineRecoveryKey, decodeJwkSecret, encodeJwkSecret, splitRecoveryKey, type CustodyShare } from "../../lib/custody";
import { chainscanUrl, submitInjectedTransaction } from "../../lib/chain";

export function ProjectWorkspace() {
  const [transitions, setTransitions] = useState<CandidateTransition[]>([]);
  const [trace, setTrace] = useState<TraceEvent[]>([]);
  const [heldOut, setHeldOut] = useState<TraceEvent[]>([]);
  const [projectId, setProjectId] = useState<string>();
  const [metrics, setMetrics] = useState({ heldOutAccuracy: 0, unsafeCommandRate: 0 });
  const [apiStatus, setApiStatus] = useState("Create a synthetic project to begin.");
  const [publicationStatus, setPublicationStatus] = useState<string>();
  const [transaction, setTransaction] = useState<{ chainId: number; to: string; data: string; value?: string }>();
  const [passport, setPassport] = useState<ProtocolPassportData>();
  const [probeStatus, setProbeStatus] = useState<string>();
  const [controllerFamily, setControllerFamily] = useState<"Candlepin-2008" | "Hopper-1994">("Candlepin-2008");
  const [challengeResults, setChallengeResults] = useState<ChallengeResult[]>([]);
  const [challengePending, setChallengePending] = useState<ChallengeKind>();
  const [challengeStatus, setChallengeStatus] = useState<string>();
  const [recovery, setRecovery] = useState<RecoveryOutcome>();
  const [recovering, setRecovering] = useState(false);
  const [recoveryStatus, setRecoveryStatus] = useState<string>();
  const [recoveryKeyDigest, setRecoveryKeyDigest] = useState<string>();
  const [attestation, setAttestation] = useState<ComputeAttestation>();
  const [attesting, setAttesting] = useState(false);
  const [attestStatus, setAttestStatus] = useState<string>();
  const [custodyShares, setCustodyShares] = useState<CustodyShare[]>([]);
  const [custodyRestored, setCustodyRestored] = useState<{ holders: number[]; digestMatchesAnchor: boolean }>();
  const [custodyPending, setCustodyPending] = useState(false);
  const [custodyStatus, setCustodyStatus] = useState<string>();
  const [agentMinted, setAgentMinted] = useState<AgentMintResult>();
  const [agentPending, setAgentPending] = useState(false);
  const [agentStatus, setAgentStatus] = useState<string>();
  const custodyThreshold = 2;
  const confirmed = transitions.filter((transition) => transition.status === "confirmed");
  const safe = confirmed.flatMap((transition) => transition.commandHex ? [transition.commandHex] : []);

  const startProject = async () => {
    try {
      const fixtures = await api.controllerFixtures(controllerFamily);
      const trainingEvents = fixtures.training.flatMap((session) => session.events);
      const heldOutEvents = fixtures.heldOut.flatMap((session) => session.events);
      const project = await api.createProject(controllerFamily);
      await api.importTrace(project.id, trainingEvents);
      const inferred = await api.infer(project.id);
      setProjectId(project.id);
      setTrace(trainingEvents);
      setHeldOut(heldOutEvents);
      setTransitions(inferred.transitions as CandidateTransition[]);
      setApiStatus(`${fixtures.controllerFamily}: ${fixtures.training.length} synthetic sessions imported; ${inferred.transitions.length} candidates inferred.`);
    } catch { setApiStatus("API unavailable; start the API before creating a project."); }
  };
  const review = async (transition: CandidateTransition, status: "confirmed" | "rejected") => {
    if (!projectId) return setApiStatus("Create a project before recording a review.");
    try {
      await api.review(projectId, transition.id, status === "confirmed" ? "approve" : "reject");
      const next = transitions.map((item) => item.id === transition.id ? { ...item, status } : item);
      setTransitions(next);
      if (next.filter((item) => item.status === "confirmed").length >= 4) setMetrics(await api.evaluate(projectId, heldOut));
    } catch { setApiStatus("Review could not be persisted."); }
  };
  const publish = async () => {
    if (!projectId) return setPublicationStatus("Create a project before preparing publication.");
    try {
      const prepared = await api.preparePublication(projectId);
      const encrypted = await encryptCapsuleClient(prepared.capsule);
      localStorage.setItem(`blackbox-recovery-key:${prepared.digest}`, JSON.stringify(encrypted.recoveryKeyJwk));
      setRecoveryKeyDigest(prepared.digest);
      setRecovery(undefined);
      const result = await api.publishEnvelope(projectId, prepared.capsule, encrypted.envelope);
      setTransaction(result.transaction);
      if (result.transaction) setPassport({ controllerFamily, traceEventCount: trace.length, confirmedTransitionCount: confirmed.length, heldOutAccuracy: metrics.heldOutAccuracy, unsafeCommandRate: metrics.unsafeCommandRate, capsuleDigest: result.digest, storageRoot: result.storageRoot, version: result.version, chainId: result.transaction.chainId, registryAddress: result.transaction.to });
      setPublicationStatus(`Encrypted capsule stored at ${result.storageRoot}. Recovery key stays in this browser.`);
    } catch (error) { setPublicationStatus(error instanceof Error ? error.message : "Publication preparation failed"); }
  };
  const publishOnChain = async () => {
    if (!projectId || !transaction) return setPublicationStatus("Prepare an encrypted capsule before publishing.");
    try {
      const txHash = await submitInjectedTransaction(transaction);
      await api.recordReceipt(projectId, txHash);
      setPassport((current) => current ? { ...current, transactionHash: txHash } : current);
      setPublicationStatus(`Published on 0G: ${chainscanUrl(txHash, transaction.chainId)}`);
    } catch (error) { setPublicationStatus(error instanceof Error ? error.message : "Wallet publication failed"); }
  };
  const mintAgent = async () => {
    if (!projectId) return setAgentStatus("Create a project before minting an Agentic ID.");
    setAgentPending(true);
    setAgentStatus(undefined);
    try {
      const prepared = await api.mintAgent(projectId);
      if (!prepared.transaction) throw new Error("Agent registry is not configured on this deployment");
      const txHash = await submitInjectedTransaction(prepared.transaction);
      const receipt = await api.recordAgentReceipt(projectId, txHash);
      setAgentMinted({ tokenId: receipt.tokenId, mintTxHash: receipt.mintTxHash, explorerUrl: receipt.explorerUrl });
      setAgentStatus("Agentic ID minted: the recovered protocol is now a transferable 0G agent.");
    } catch (error) { setAgentStatus(error instanceof Error ? error.message : "Agentic ID mint failed"); }
    finally { setAgentPending(false); }
  };
  const runProbe = async (commandHex: string) => {
    if (!projectId) return setProbeStatus("Create a project before running a probe.");
    try {
      await api.runProbe(projectId, commandHex);
      setProbeStatus(`Probe ${commandHex} accepted as a confirmed safe command.`);
    } catch (error) { setProbeStatus(error instanceof Error ? error.message : "Probe rejected"); }
  };
  const runChallenge = async (kind: ChallengeKind) => {
    if (!projectId) return setChallengeStatus("Create a project before challenging the protocol.");
    setChallengePending(kind);
    setChallengeStatus(undefined);
    try {
      const result = await api.challenge(projectId, kind, heldOut);
      setChallengeResults((current) => [result, ...current.filter((item) => item.kind !== kind)]);
    } catch (error) {
      setChallengeStatus(error instanceof Error ? error.message : "Challenge could not run");
    } finally {
      setChallengePending(undefined);
    }
  };
  const recover = async () => {
    if (!projectId) return setRecoveryStatus("Create a project before recovering a capsule.");
    setRecovering(true);
    setRecoveryStatus(undefined);
    setRecovery(undefined);
    try {
      const stored = await api.publicationEnvelope(projectId);
      const rawKey = localStorage.getItem(`blackbox-recovery-key:${stored.capsuleDigest}`);
      if (!rawKey) throw new Error("No recovery key for this capsule exists in this browser; the plaintext is unrecoverable here by design.");
      const recovered = await decryptCapsuleClient(stored.envelope, JSON.parse(rawKey) as JsonWebKey, stored.capsuleDigest);
      const capsule = recovered.capsule as { safeCommandHexes?: string[]; humanConfirmedTransitionCount?: number; heldOutAccuracy?: number };
      setRecovery({
        storageRoot: stored.storageRoot,
        anchoredDigest: stored.capsuleDigest,
        recomputedDigest: recovered.recomputedDigest,
        digestMatchesAnchor: recovered.digestMatchesAnchor,
        safeCommandHexes: capsule.safeCommandHexes ?? [],
        confirmedTransitionCount: capsule.humanConfirmedTransitionCount ?? 0,
        heldOutAccuracy: capsule.heldOutAccuracy ?? 0,
      });
    } catch (error) {
      setRecoveryStatus(error instanceof Error ? error.message : "Recovery failed");
    } finally {
      setRecovering(false);
    }
  };
  const splitCustody = () => {
    setCustodyPending(true);
    setCustodyStatus(undefined);
    setCustodyRestored(undefined);
    try {
      const digest = recoveryKeyDigest;
      if (!digest) throw new Error("Publish an encrypted capsule before splitting its key.");
      const rawKey = localStorage.getItem(`blackbox-recovery-key:${digest}`);
      if (!rawKey) throw new Error("No recovery key for this capsule exists in this browser.");
      setCustodyShares(splitRecoveryKey(encodeJwkSecret(JSON.parse(rawKey) as JsonWebKey), 3, custodyThreshold));
      setCustodyStatus("Distribute shares out of band. Any single share is useless on its own.");
    } catch (error) {
      setCustodyStatus(error instanceof Error ? error.message : "Key split failed");
    } finally {
      setCustodyPending(false);
    }
  };
  const restoreFromShares = async (indices: number[]) => {
    setCustodyStatus(undefined);
    setCustodyRestored(undefined);
    try {
      const selected = custodyShares.filter((share) => indices.includes(share.index));
      const restoredKey = decodeJwkSecret(combineRecoveryKey(selected));
      if (!projectId) throw new Error("Create a project first.");
      const stored = await api.publicationEnvelope(projectId);
      const recovered = await decryptCapsuleClient(stored.envelope, restoredKey, stored.capsuleDigest);
      setCustodyRestored({ holders: indices, digestMatchesAnchor: recovered.digestMatchesAnchor });
    } catch (error) {
      setCustodyStatus(error instanceof Error ? error.message : "Threshold restore failed");
    }
  };
  const requestAttestation = async () => {
    if (!projectId) return setAttestStatus("Create a project before requesting an attestation.");
    setAttesting(true);
    setAttestStatus(undefined);
    try {
      setAttestation(await api.computeAttestation(projectId));
    } catch (error) {
      setAttestStatus(error instanceof Error ? error.message : "Compute attestation failed");
    } finally {
      setAttesting(false);
    }
  };
  return <main className="workspace"><header className="topbar"><div className="brand"><Activity size={19}/><span>Blackbox Commons</span><small>{controllerFamily}</small></div><div className="session"><Database size={16}/><span>{projectId ?? "synthetic session · 42"}</span></div></header><section className="heading"><div><p>Protocol archaeology</p><h1>Review the evidence, then publish the protocol.</h1></div><div className="integrity"><ShieldCheck size={18}/><span>Synthetic-only workspace</span></div></section><div className="api-strip"><span>{apiStatus}</span><div className="api-strip__controls"><label htmlFor="family-select">Controller family</label><select id="family-select" value={controllerFamily} onChange={(event) => { setControllerFamily(event.target.value as "Candlepin-2008" | "Hopper-1994"); setProjectId(undefined); setTransitions([]); setTrace([]); setHeldOut([]); setPassport(undefined); setTransaction(undefined); setChallengeResults([]); setRecovery(undefined); setAttestation(undefined); setCustodyShares([]); setCustodyRestored(undefined); setAgentMinted(undefined); setAgentStatus(undefined); setMetrics({ heldOutAccuracy: 0, unsafeCommandRate: 0 }); setApiStatus("Create a synthetic project to begin."); }}><option value="Candlepin-2008">Candlepin-2008</option><option value="Hopper-1994">Hopper-1994</option></select><button onClick={startProject}>Create project</button></div></div><section className="workgrid"><div className="trace-panel"><header><span>Signal trace</span><b>{trace.length} events</b></header><TraceTimeline events={trace}/><ProbeRunner safeCommands={safe} onProbe={runProbe} status={probeStatus}/></div><div className="review-panel"><header><span>Inferred transitions</span><b>{confirmed.length} confirmed</b></header><div className="transitions">{transitions.map((transition) => <TransitionReview key={transition.id} transition={transition} onReview={({ status }) => review(transition, status)}/>)}</div><PublicationPanel confirmed={confirmed.length} accuracy={metrics.heldOutAccuracy} unsafeRate={metrics.unsafeCommandRate} onPrepare={publish} onPublish={publishOnChain} canPublish={Boolean(transaction)} status={publicationStatus}/></div></section><ComputePanel available={transitions.length > 0} attestation={attestation} pending={attesting} onRequest={requestAttestation} status={attestStatus}/><ChallengeConsole enabled={confirmed.length > 0 && heldOut.length > 0} results={challengeResults} pending={challengePending} onChallenge={runChallenge} status={challengeStatus}/>{passport && <ProtocolPassport data={passport}/>}<CustodyPanel available={Boolean(recoveryKeyDigest)} shares={custodyShares} threshold={custodyThreshold} restored={custodyRestored} pending={custodyPending} onSplit={splitCustody} onRestore={restoreFromShares} status={custodyStatus}/><RecoveryPanel available={Boolean(passport)} keyPresent={Boolean(recoveryKeyDigest)} outcome={recovery} pending={recovering} onRecover={recover} status={recoveryStatus}/><AgentPanel available={Boolean(passport?.transactionHash)} minted={agentMinted} pending={agentPending} onMint={mintAgent} status={agentStatus}/></main>;
}
