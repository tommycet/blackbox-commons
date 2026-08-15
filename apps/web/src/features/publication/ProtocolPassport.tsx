import { useState } from "react";
import { AlertTriangle, BadgeCheck, Database, Download, ExternalLink, LockKeyhole, RefreshCw, ShieldCheck } from "lucide-react";
import { chainscanUrl, networkForChain } from "../../lib/chain";
import { verifyPassportOnchain, type VerificationReport } from "../../lib/verify";

export interface ProtocolPassportData {
  controllerFamily: string;
  traceEventCount: number;
  confirmedTransitionCount: number;
  heldOutAccuracy: number;
  unsafeCommandRate: number;
  capsuleDigest: string;
  storageRoot: string;
  version: number;
  chainId: number;
  registryAddress: string;
  transactionHash?: string;
}

export function ProtocolPassport({ data }: { data: ProtocolPassportData }) {
  const network = networkForChain(data.chainId);
  const [report, setReport] = useState<VerificationReport>();
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string>();
  const verify = async () => {
    setVerifying(true);
    setVerifyError(undefined);
    setReport(undefined);
    try {
      setReport(await verifyPassportOnchain(data));
    } catch (error) {
      setVerifyError(error instanceof Error ? error.message : "Verification could not reach the 0G RPC");
    } finally {
      setVerifying(false);
    }
  };
  const publicationUrl = data.transactionHash ? chainscanUrl(data.transactionHash, data.chainId) : undefined;
  const download = () => {
    const passport = {
      schema: "blackbox-commons.protocol-passport/v1",
      generatedAt: new Date().toISOString(),
      controllerFamily: data.controllerFamily,
      evidence: {
        syntheticTraceEventCount: data.traceEventCount,
        humanConfirmedTransitionCount: data.confirmedTransitionCount,
        heldOutAccuracy: data.heldOutAccuracy,
        unsafeCommandRate: data.unsafeCommandRate,
      },
      encryption: { mode: "AES-256-GCM", recoveryKey: "browser-local; intentionally excluded" },
      storage: { network: network.chainId, encryptedEnvelopeRoot: data.storageRoot },
      registry: { chainId: data.chainId, address: data.registryAddress, version: data.version, capsuleDigest: data.capsuleDigest, transactionHash: data.transactionHash ?? null },
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(passport, null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `protocol-passport-${data.capsuleDigest.slice(0, 12)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };
  return <section className="passport" aria-label="Protocol passport">
    <header><div><p>Protocol Passport</p><h2>One receipt for every trust boundary.</h2></div><span className={publicationUrl ? "passport__seal passport__seal--anchored" : "passport__seal"}>{publicationUrl ? "Onchain anchored" : "Storage anchored"}</span></header>
    <p className="passport__lede">A portable proof bundle for a technician, auditor, or judge—without exposing the controller trace plaintext or browser recovery key.</p>
    <ol className="passport__chain">
      <li><Database size={17}/><div><strong>Synthetic evidence</strong><span>{data.traceEventCount} opaque events from {data.controllerFamily}</span></div><BadgeCheck size={17}/></li>
      <li><ShieldCheck size={17}/><div><strong>Human safety gate</strong><span>{data.confirmedTransitionCount} confirmed · {(data.heldOutAccuracy * 100).toFixed(0)}% held-out accuracy · {(data.unsafeCommandRate * 100).toFixed(0)}% unsafe</span></div><BadgeCheck size={17}/></li>
      <li><LockKeyhole size={17}/><div><strong>Browser-only encryption</strong><span>AES-256-GCM envelope; recovery key never enters the API or chain</span></div><BadgeCheck size={17}/></li>
      <li><Database size={17}/><div><strong>0G Storage envelope</strong><code title={data.storageRoot}>{compact(data.storageRoot)}</code></div><BadgeCheck size={17}/></li>
      <li><ShieldCheck size={17}/><div><strong>{network.chainId === 16602 ? "Galileo rehearsal" : "0G mainnet registry"}</strong><span>Capsule digest {compact(data.capsuleDigest)} · v{data.version}</span></div>{publicationUrl ? <a href={publicationUrl} target="_blank" rel="noreferrer" aria-label="Open publication in Chainscan"><ExternalLink size={17}/></a> : <span className="passport__pending">awaiting signature</span>}</li>
    </ol>
    <footer><button onClick={download}><Download size={15}/> Download protocol passport</button><button className="passport__verify" onClick={verify} disabled={verifying}><RefreshCw size={15}/> {verifying ? "Reading 0G registry…" : "Verify onchain"}</button><span>{publicationUrl ? "Public metadata is independently verifiable on 0G." : "Storage proof is ready; wallet signature completes the public anchor."}</span></footer>
    {verifyError && <p className="passport__verify-error">{verifyError}</p>}
    {report && <div className={report.verified ? "passport__report passport__report--verified" : "passport__report passport__report--failed"} role="region" aria-label="Onchain verification report">
      <p>{report.verified ? "Verified directly against the 0G registry." : "This passport does not match the onchain record."}</p>
      <small>eth_call {report.registryAddress} via {report.rpcUrl} (chain {report.chainId}){report.record ? ` · publisher ${report.record.publisher}` : ""}</small>
      <ul>{report.checks.map((check) => <li key={check.label} className={check.passed ? "passport__check--pass" : "passport__check--fail"}>{check.passed ? <BadgeCheck size={15}/> : <AlertTriangle size={15}/>}<span>{check.label}</span><code>{check.passed ? check.actual : `${check.actual} ≠ ${check.expected}`}</code></li>)}</ul>
    </div>}
  </section>;
}

function compact(value: string): string {
  return value.length > 22 ? `${value.slice(0, 12)}…${value.slice(-8)}` : value;
}
