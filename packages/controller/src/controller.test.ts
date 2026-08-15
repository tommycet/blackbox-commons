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

  it("scopes every scenario to its own session with unique event IDs", () => {
    const controller = new SyntheticController(42);
    const scenarios = ["strike", "spare", "foul", "droppedPacket", "faultRecovery"] as Scenario[];
    const events = scenarios.flatMap((scenario) => controller.runScenario(scenario));
    const sessionIds = new Set(events.map((event) => event.sessionId));
    expect(sessionIds.size).toBe(scenarios.length);
    expect(new Set(events.map((event) => event.id)).size).toBe(events.length);
    for (const scenario of scenarios) {
      expect(sessionIds.has(controller.sessionIdFor(scenario))).toBe(true);
    }
  });

  it("exposes three training sessions and two held-out sessions without state IDs", () => {
    expect(getTrainingFixtures().training_sessions).toHaveLength(3);
    expect(getHeldOutFixtures().held_out_sessions).toHaveLength(2);
  });
});
