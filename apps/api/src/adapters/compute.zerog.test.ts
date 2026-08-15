import { describe, expect, it, vi } from "vitest";
import type { CandidateTransition } from "@blackbox/protocol-core";
import { ZeroGComputeAdapter } from "./compute.js";

const candidates: CandidateTransition[] = [
  { id: "t1", fromState: "Idle", eventKey: "tx:aa:01", toState: "observation_ball_entered", evidenceEventIds: ["tx1", "obs1"], confidence: 0.9, status: "confirmed", commandHex: "aa0100" },
];

function jsonResponse(body: unknown, ok = true, status = 200) {
  return { ok, status, json: async () => body } as unknown as Response;
}

describe("ZeroGComputeAdapter", () => {
  it("posts metadata only to the 0G Compute Router", async () => {
    const request = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      expect(body.model).toBe("test-model");
      expect(JSON.stringify(body)).not.toContain("payloadHex");
      expect(body.messages[0].content).toContain("evidenceCount");
      return jsonResponse({ choices: [{ message: { content: JSON.stringify({ explanations: ["ok"], nextProbe: { commands: ["aa0100"] } }) } }] });
    });
    const adapter = new ZeroGComputeAdapter({ apiKey: "key", model: "test-model", fetch: request as unknown as typeof fetch });
    const result = await adapter.explain(candidates);
    expect(result.nextProbe.commands).toEqual(["aa0100"]);
    expect(request).toHaveBeenCalledOnce();
    expect(request.mock.calls[0][0]).toBe("https://router-api.0g.ai/v1/chat/completions");
  });

  it("fails closed on a malformed structured response", async () => {
    const request = vi.fn(async () => jsonResponse({ choices: [{ message: { content: JSON.stringify({ explanations: "not-an-array" }) } }] }));
    const adapter = new ZeroGComputeAdapter({ apiKey: "key", model: "test-model", fetch: request as unknown as typeof fetch });
    await expect(adapter.explain(candidates)).rejects.toThrow();
  });

  it("fails closed on a non-success router status", async () => {
    const request = vi.fn(async () => jsonResponse({}, false, 503));
    const adapter = new ZeroGComputeAdapter({ apiKey: "key", model: "test-model", fetch: request as unknown as typeof fetch });
    await expect(adapter.explain(candidates)).rejects.toThrow("503");
  });
});
