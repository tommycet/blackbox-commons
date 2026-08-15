import { encodeFrame } from "./codec.js";
import type { Frame } from "./codec.js";
import type { Observation, TraceEvent } from "@blackbox/protocol-core";

export type State = "Idle" | "BallInFlight" | "AwaitingPinset" | "PinsetCycling" | "ScoreReady" | "Fault";
export type Scenario = "strike" | "spare" | "foul" | "droppedPacket" | "faultRecovery";

export interface ScenarioResult {
  scenario: Scenario;
  events: TraceEvent[];
}

const opcodeByStep = {
  reset: "RESET",
  ball: "BALL_IN_FLIGHT",
  pinset: "AWAITING_PINSET",
  cycle: "PINSET_CYCLING",
  score: "SCORE_READY",
  fault: "FAULT",
} as const;

type Step = keyof typeof opcodeByStep;

export class SyntheticController {
  private state: State = "Idle";
  private readonly sessionId: string;
  private hiddenState: { probeCount: number; lastFrame: Frame | null } = { probeCount: 0, lastFrame: null };

  constructor(seed = 42) {
    this.sessionId = `session_${seed.toString(16).padStart(8, "0")}`;
  }

  runScenario(name: Scenario): TraceEvent[] {
    const steps: Record<Scenario, Array<[Step, "rx" | "tx" | "observation", Observation?]>> = {
      strike: [["reset", "tx"], ["ball", "rx", "ball_entered"], ["pinset", "tx", "pins_set"], ["cycle", "tx"], ["score", "observation", "cycle_complete"]],
      spare: [["reset", "tx"], ["ball", "rx", "ball_entered"], ["pinset", "tx", "pins_set"], ["cycle", "tx"], ["ball", "rx"], ["score", "observation", "cycle_complete"]],
      foul: [["reset", "tx"], ["ball", "rx", "ball_entered"], ["fault", "observation", "foul"]],
      droppedPacket: [["reset", "tx"], ["ball", "rx", "ball_entered"], ["pinset", "tx", "pins_set"], ["cycle", "tx"], ["score", "observation", "cycle_complete"]],
      faultRecovery: [["reset", "tx"], ["ball", "rx", "ball_entered"], ["fault", "observation", "foul"], ["reset", "tx"], ["ball", "rx"], ["score", "observation", "cycle_complete"]],
    };

    return steps[name].map(([step, direction, observation], index) => this.event(index, step, direction, observation));
  }

  runProbe(events: TraceEvent[]): TraceEvent[] {
    return events.map((event, index) => {
      this.hiddenState.probeCount += 1;
      return this.event(event.atMs + index + 1, "score", "observation", "cycle_complete");
    });
  }

  getScenarioFixtures(): Record<Scenario, ScenarioResult> {
    return Object.fromEntries(
      (["strike", "spare", "foul", "droppedPacket", "faultRecovery"] as Scenario[]).map((scenario) => [scenario, { scenario, events: this.runScenario(scenario) }]),
    ) as Record<Scenario, ScenarioResult>;
  }

  private event(atMs: number, step: Step, direction: TraceEvent["direction"], observation?: Observation): TraceEvent {
    this.state = step === "ball" ? "BallInFlight" : step === "pinset" ? "AwaitingPinset" : step === "cycle" ? "PinsetCycling" : step === "score" ? "ScoreReady" : step === "fault" ? "Fault" : "Idle";
    const frame = encodeFrame(opcodeByStep[step], [atMs & 0xff, observation ? observation.length : 0]);
    this.hiddenState.lastFrame = frame;
    return {
      id: `${this.sessionId}_e${atMs.toString().padStart(3, "0")}`,
      sessionId: this.sessionId,
      atMs,
      direction,
      payloadHex: `${frame.opcode.length.toString(16).padStart(2, "0")}${frame.payloadLength.toString(16).padStart(2, "0")}${frame.payload.map((byte) => byte.toString(16).padStart(2, "0")).join("")}${frame.checksum.toString(16).padStart(2, "0")}`,
      ...(observation ? { observation } : {}),
    };
  }
}
