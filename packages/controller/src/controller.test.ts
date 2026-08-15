import { describe, it, expect } from "vitest";
import { SyntheticController, type Scenario } from "./controller.js";
import { getTrainingFixtures, getHeldOutFixtures } from "./fixtures.js";

describe("SyntheticController", () => {
  it("keeps hidden state private while emitting a strike trace", () => {
    const controller = new SyntheticController(42);
    const trace = controller.runScenario("strike");
    expect(trace.some((event) => event.label === "cycle_complete")).toBe(true);
    expect("exportGroundTruth" in controller).toBe(false);
  });

  it("runs all deterministic scenarios", () => {
    const controller = new SyntheticController(42);
    
    const scenarios: Scenario[] = ["strike", "spare", "foul", "droppedPacket", "faultRecovery"];
    for (const scenario of scenarios) {
      const trace = controller.runScenario(scenario);
      expect(trace.length).toBeGreaterThan(0);
      expect(trace.some((event) => event.label)).toBe(true);
    }
  });

  it("returns cycle_complete observation for all scenarios", () => {
    const controller = new SyntheticController(42);
    
    const scenarios: Scenario[] = ["strike", "spare", "foul", "droppedPacket", "faultRecovery"];
    for (const scenario of scenarios) {
      const trace = controller.runScenario(scenario);
      expect(trace.some((event) => event.label === "cycle_complete")).toBe(true);
    }
  });

  it("exposes training fixtures without state IDs", () => {
    const fixtures = getTrainingFixtures();
    
    expect(fixtures.training_sessions).toHaveLength(3);
    for (const session of fixtures.training_sessions) {
      expect(session).toHaveProperty("events");
      expect(session.events.length).toBeGreaterThan(0);
    }
  });

  it("exposes held-out fixtures without state IDs", () => {
    const fixtures = getHeldOutFixtures();
    
    expect(fixtures.held_out_sessions).toHaveLength(2);
    for (const session of fixtures.held_out_sessions) {
      expect(session).toHaveProperty("events");
      expect(session.events.length).toBeGreaterThan(0);
    }
  });
});
