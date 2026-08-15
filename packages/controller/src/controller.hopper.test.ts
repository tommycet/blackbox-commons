import { describe, expect, it } from "vitest";
import { HopperController, type HopperScenario } from "./controller.hopper.js";
import { SyntheticController } from "./controller.js";
import { inferProtocol } from "@blackbox/protocol-core";
import type { TraceEvent } from "@blackbox/protocol-core";

const scenarios: HopperScenario[] = ["nominalBatch", "shortWeight", "jamClear", "purgeCycle", "sensorGlitch"];

function labelsFor(events: TraceEvent[]) {
  return events.flatMap((event) => event.observation ? [{ eventId: event.id, observation: event.observation }] : []);
}

describe("Hopper-1994 controller", () => {
  it("keeps hidden state private and emits deterministic traces", () => {
    const first = new HopperController(1994).runScenario("nominalBatch");
    const second = new HopperController(1994).runScenario("nominalBatch");
    expect(first).toEqual(second);
    expect("exportGroundTruth" in new HopperController()).toBe(false);
  });

  it("produces frames that do not collide with Candlepin-2008 traces", () => {
    const hopper = new HopperController(1994).runScenario("nominalBatch");
    const candlepin = new SyntheticController(42).runScenario("strike");
    const candlepinHex = new Set(candlepin.map((event) => event.payloadHex));
    for (const event of hopper) expect(candlepinHex.has(event.payloadHex)).toBe(false);
  });

  it("scopes every scenario to its own session with unique event IDs", () => {
    const controller = new HopperController(1994);
    const events = scenarios.flatMap((scenario) => controller.runScenario(scenario));
    expect(new Set(events.map((event) => event.sessionId)).size).toBe(scenarios.length);
    expect(new Set(events.map((event) => event.id)).size).toBe(events.length);
  });

  it("yields inferable transitions from the foreign wire format", () => {
    const controller = new HopperController(1994);
    const events = ["nominalBatch", "jamClear"].flatMap((scenario) => controller.runScenario(scenario as HopperScenario));
    const transitions = inferProtocol(events, labelsFor(events));
    expect(transitions.length).toBeGreaterThanOrEqual(3);
    for (const transition of transitions) {
      expect(transition.status).toBe("proposed");
      expect(transition.commandHex).toMatch(/^[0-9a-f]+$/);
    }
  });

  it("exposes all five scenarios as fixtures", () => {
    const fixtures = new HopperController(1994).getScenarioFixtures();
    for (const scenario of scenarios) expect(fixtures[scenario].events.length).toBeGreaterThan(0);
  });
});
