import type { CandidateTransition } from "@blackbox/protocol-core";
import type { ComputeAdapter, ComputeExplanation } from "./compute.js";

export class FakeComputeAdapter implements ComputeAdapter {
  constructor(private readonly response: ComputeExplanation) {}
  async explain(_candidates: CandidateTransition[]): Promise<ComputeExplanation> { return this.response; }
}

export class InvalidComputeAdapter implements ComputeAdapter {
  async explain(_candidates: CandidateTransition[]): Promise<ComputeExplanation> {
    throw new Error("invalid compute response");
  }
}
