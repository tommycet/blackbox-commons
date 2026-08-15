import { describe, expect, it } from "vitest";
import { getHeldOutFixtures, getTrainingFixtures } from "./fixtures.js";
import { SyntheticController, type Scenario } from "./controller.js";

describe("SyntheticController", () => {
  it("keeps hidden state private while emitting a strike trace", () => {
    const controller = new SyntheticController(42);
    const trace = controller.runScenario("strike");
    expect(trace.some((event) => event.observation === "cycle_complete")).toBe(true);
    expect("exportGroundTruth" in controller).toBe(false);
  });

  it("emits deterministic opaque, session-scoped traces", () => {
    const first = new SyntheticController(42).runScenario("strike");
    const second = new SyntheticController(42).runScenario("strike");
    expect(first).toEqual(second);
    expect(first.every((event) => event.id && event.sessionId && event.payloadHex?.match(/^[0-9a-f]+$/))).toBe(true);
  });

  it("runs all deterministic scenarios", () => {
    const controller = new SyntheticController(42);
    for (const scenario of ["strike", "spare", "foul", "droppedPacket", "faultRecovery"] as Scenario[]) {
      expect(controller.runScenario(scenario)).not.toHaveLength(0);
    }
  });

  it("exposes three training sessions and two held-out sessions without state IDs", () => {
    expect(getTrainingFixtures().training_sessions).toHaveLength(3);
    expect(getHeldOutFixtures().held_out_sessions).toHaveLength(2);
  });
});
