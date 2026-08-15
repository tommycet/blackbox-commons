import { z } from "zod";
import type { CandidateTransition } from "@blackbox/protocol-core";

const computeResponseSchema = z.object({
  explanations: z.array(z.string()).max(20),
  nextProbe: z.object({ commands: z.array(z.string()).max(5) }),
});

export type ComputeExplanation = z.infer<typeof computeResponseSchema>;

export interface ComputeAdapter {
  explain(candidates: CandidateTransition[]): Promise<ComputeExplanation>;
}

export interface ZeroGComputeOptions {
  apiKey: string;
  model: string;
  fetch?: typeof fetch;
}

export class ZeroGComputeAdapter implements ComputeAdapter {
  private readonly request: typeof fetch;

  constructor(private readonly options: ZeroGComputeOptions) {
    this.request = options.fetch ?? fetch;
  }

  async explain(candidates: CandidateTransition[]): Promise<ComputeExplanation> {
    const metadata = candidates.map(({ id, fromState, eventKey, toState, evidenceEventIds, confidence, status, commandHex }) => ({
      id, fromState, eventKey, toState, evidenceCount: evidenceEventIds.length, confidence, status, commandHex,
    }));
    const response = await this.request("https://router-api.0g.ai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.options.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: this.options.model,
        response_format: { type: "json_object" },
        messages: [{ role: "user", content: JSON.stringify({ task: "Explain candidate protocol transitions. Do not assert truth or invent commands.", candidates: metadata }) }],
      }),
    });
    if (!response.ok) throw new Error(`0G Compute request failed: ${response.status}`);
    const payload = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
    const content = payload.choices?.[0]?.message?.content;
    if (!content) throw new Error("0G Compute returned no structured content");
    return computeResponseSchema.parse(JSON.parse(content));
  }
}
