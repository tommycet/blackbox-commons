import type { CandidateTransition } from "@blackbox/protocol-core";
import { Check, X } from "lucide-react";

export function TransitionReview({ transition, onReview }: { transition: CandidateTransition; onReview: (review: { status: "confirmed" | "rejected" }) => void }) {
  const confirmed = transition.status === "confirmed";
  return <article className={`transition transition--${transition.status}`}>
    <div><strong>{transition.fromState}</strong><span className="arrow">→</span><strong>{transition.toState}</strong><small>{transition.eventKey} · evidence {transition.evidenceEventIds.length} · confidence {(transition.confidence * 100).toFixed(0)}%</small></div>
    <div className="transition__actions">
      <button className="icon-button confirm" aria-label="Confirm behavior" disabled={confirmed} onClick={() => onReview({ status: "confirmed" })}><Check size={16} /></button>
      <button className="icon-button reject" aria-label="Reject behavior" disabled={transition.status === "rejected"} onClick={() => onReview({ status: "rejected" })}><X size={16} /></button>
    </div>
  </article>;
}
