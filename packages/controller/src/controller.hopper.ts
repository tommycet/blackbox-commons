import { encodeHopperFrame, hopperFrameToHex } from "./codec.hopper.js";
import type { HopperFrame, HopperOpcode } from "./codec.hopper.js";
import type { Observation, TraceEvent } from "@blackbox/protocol-core";

export type HopperState = "Standby" | "Feeding" | "Weighing" | "Discharging" | "Jammed";
export type HopperScenario = "nominalBatch" | "shortWeight" | "jamClear" | "purgeCycle" | "sensorGlitch";

export interface HopperScenarioResult {
  scenario: HopperScenario;
  events: TraceEvent[];
}

const opcodeByStep = {
  standby: "STANDBY",
  feed: "FEED_ENGAGE",
  weigh: "WEIGH_SETTLE",
  discharge: "DISCHARGE",
  jam: "JAM",
  purge: "PURGE",
} as const satisfies Record<string, HopperOpcode>;

type HopperStep = keyof typeof opcodeByStep;

/**
 * Hopper-1994 synthetic controller: a second, genuinely different device family.
 * Hidden state stays private exactly as in Candlepin-2008, so inference must work
 * from opaque frames alone.
 */
export class HopperController {
  private state: HopperState = "Standby";
  private readonly seedLabel: string;
  private activeSessionId: string;
  private hiddenState: { batchCount: number; lastFrame: HopperFrame | null } = { batchCount: 0, lastFrame: null };

  constructor(seed = 1994) {
    this.seedLabel = seed.toString(16).padStart(8, "0");
    this.activeSessionId = `hopper_${this.seedLabel}`;
  }

  sessionIdFor(scenario: HopperScenario): string {
    return `hopper_${this.seedLabel}_${scenario}`;
  }

  runScenario(name: HopperScenario): TraceEvent[] {
    const steps: Record<HopperScenario, Array<[HopperStep, "rx" | "tx" | "observation", Observation?]>> = {
      nominalBatch: [["standby", "tx"], ["feed", "rx", "ball_entered"], ["weigh", "tx", "pins_set"], ["discharge", "tx"], ["standby", "observation", "cycle_complete"]],
      jamClear: [["jam", "tx"], ["purge", "tx", "foul"], ["standby", "tx"], ["feed", "rx", "ball_entered"], ["weigh", "tx", "pins_set"], ["discharge", "tx"], ["standby", "observation", "cycle_complete"]],
      purgeCycle: [["jam", "tx"], ["purge", "tx", "foul"], ["standby", "tx"], ["feed", "rx", "ball_entered"], ["weigh", "tx", "pins_set"], ["discharge", "tx"], ["standby", "observation", "cycle_complete"]],
      shortWeight: [["standby", "tx"], ["feed", "rx", "ball_entered"], ["weigh", "tx", "pins_set"], ["discharge", "tx"], ["standby", "observation", "cycle_complete"]],
      sensorGlitch: [["jam", "tx"], ["purge", "tx", "foul"], ["standby", "tx"], ["feed", "rx", "ball_entered"], ["weigh", "tx", "pins_set"], ["discharge", "tx"], ["standby", "observation", "cycle_complete"]],
    };
    this.activeSessionId = this.sessionIdFor(name);
    this.state = "Standby";
    return steps[name].map(([step, direction, observation], index) => this.event(index, step, direction, observation));
  }

  getScenarioFixtures(): Record<HopperScenario, HopperScenarioResult> {
    return Object.fromEntries(
      (["nominalBatch", "shortWeight", "jamClear", "purgeCycle", "sensorGlitch"] as HopperScenario[])
        .map((scenario) => [scenario, { scenario, events: this.runScenario(scenario) }]),
    ) as Record<HopperScenario, HopperScenarioResult>;
  }

  private event(atMs: number, step: HopperStep, direction: TraceEvent["direction"], observation?: Observation): TraceEvent {
    this.state = step === "feed" ? "Feeding" : step === "weigh" ? "Weighing" : step === "discharge" ? "Discharging" : step === "jam" ? "Jammed" : "Standby";
    if (step === "discharge") this.hiddenState.batchCount += 1;
    const frame = encodeHopperFrame(opcodeByStep[step], [atMs & 0xff, observation ? observation.length : 0]);
    this.hiddenState.lastFrame = frame;
    return {
      id: `${this.activeSessionId}_e${atMs.toString().padStart(3, "0")}`,
      sessionId: this.activeSessionId,
      atMs,
      direction,
      payloadHex: hopperFrameToHex(frame),
      ...(observation ? { observation } : {}),
    };
  }
}
