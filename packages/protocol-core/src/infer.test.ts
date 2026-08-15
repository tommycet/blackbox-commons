import { describe, it, expect } from "vitest";
import { inferProtocol } from "./infer.js";
import type { TraceEvent, Observation, CandidateTransition } from "./schema.js";

describe("inferProtocol", () => {
  const trainingTrace: TraceEvent[] = [
    { id: "e0", sessionId: "s1", atMs: 100, direction: "tx", payloadHex: "01020304" },
    { id: "e1", sessionId: "s1", atMs: 200, direction: "rx", payloadHex: "02010506", observation: "ball_entered" },
    { id: "e2", sessionId: "s1", atMs: 300, direction: "tx", payloadHex: "03020708" },
    { id: "e3", sessionId: "s1", atMs: 400, direction: "tx", payloadHex: "0401090a", observation: "pins_set" },
    { id: "e4", sessionId: "s1", atMs: 500, direction: "tx", payloadHex: "05020b0c" },
    { id: "e5", sessionId: "s1", atMs: 600, direction: "observation", payloadHex: "06010d0e", observation: "cycle_complete" },
    { id: "e6", sessionId: "s1", atMs: 700, direction: "tx", payloadHex: "07020f10" },
    { id: "e7", sessionId: "s1", atMs: 800, direction: "rx", payloadHex: "08011112", observation: "cycle_complete" },
  ];

  it("proposes a transition from repeated labeled paths", () => {
    const result = inferProtocol(trainingTrace, [
      { eventId: "e3", observation: "ball_entered" as Observation },
      { eventId: "e7", observation: "cycle_complete" as Observation },
    ]);
    expect(result).toContainEqual(
      expect.objectContaining({
        status: "proposed",
      }),
    );
  });

  it("returns empty array when no labels match", () => {
    const result = inferProtocol(trainingTrace, [
      { eventId: "nonexistent", observation: "ball_entered" as Observation },
    ]);
    expect(result).toHaveLength(0);
  });

  it("infers transitions based on signature patterns", () => {
    const labeledEvents: Array<{ eventId: string; observation: Observation }> = [
      { eventId: "e3", observation: "pins_set" },
      { eventId: "e5", observation: "cycle_complete" },
    ];

    const result = inferProtocol(trainingTrace, labeledEvents);

    expect(result.length).toBeGreaterThan(0);
    result.forEach((transition: CandidateTransition) => {
      expect(transition).toHaveProperty("id");
      expect(transition).toHaveProperty("status");
      expect(transition).toHaveProperty("commandHex");
      expect(["proposed", "uncertain", "confirmed", "rejected"]).toContain(transition.status);
    });
  });
});
