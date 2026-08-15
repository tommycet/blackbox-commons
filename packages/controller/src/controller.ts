import { encodeFrame, frameToHex } from "./codec.js";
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
  scoreRequest: "SCORE_READY",
  score: "SCORE_READY",
  fault: "FAULT",
} as const;

type Step = keyof typeof opcodeByStep;

export class SyntheticController {
  private state: State = "Idle";
  private readonly seedLabel: string;
  private activeSessionId: string;
  private hiddenState: { probeCount: number; lastFrame: Frame | null } = { probeCount: 0, lastFrame: null };

  constructor(seed = 42) {
    this.seedLabel = seed.toString(16).padStart(8, "0");
    this.activeSessionId = `session_${this.seedLabel}`;
  }

  sessionIdFor(scenario: Scenario): string {
    return `session_${this.seedLabel}_${scenario}`;
  }

  runScenario(name: Scenario): TraceEvent[] {
    const steps: Record<Scenario, Array<[Step, "rx" | "tx" | "observation", Observation?]>> = {
      strike: [["reset", "tx"], ["ball", "rx", "ball_entered"], ["pinset", "tx", "pins_set"], ["cycle", "tx"], ["scoreRequest", "tx"], ["score", "observation", "cycle_complete"]],
      spare: [["reset", "tx"], ["ball", "rx", "ball_entered"], ["pinset", "tx", "pins_set"], ["cycle", "tx"], ["scoreRequest", "tx"], ["score", "observation", "cycle_complete"]],
      foul: [["reset", "tx"], ["ball", "rx", "ball_entered"], ["fault", "observation", "foul"]],
      droppedPacket: [["reset", "tx"], ["ball", "rx", "ball_entered"], ["pinset", "tx", "pins_set"], ["scoreRequest", "tx"], ["score", "observation", "cycle_complete"]],
      faultRecovery: [["reset", "tx"], ["ball", "rx", "ball_entered"], ["fault", "observation", "foul"], ["reset", "tx"], ["pinset", "tx", "pins_set"], ["cycle", "tx"], ["scoreRequest", "tx"], ["score", "observation", "cycle_complete"]],
    };

    this.activeSessionId = this.sessionIdFor(name);
    this.state = "Idle";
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
    this.state = step === "ball" ? "BallInFlight" : step === "pinset" ? "AwaitingPinset" : step === "cycle" ? "PinsetCycling" : step === "score" || step === "scoreRequest" ? "ScoreReady" : step === "fault" ? "Fault" : "Idle";
    const frame = encodeFrame(opcodeByStep[step], step === "scoreRequest" ? [0x01] : [atMs & 0xff, observation ? observation.length : 0]);
    this.hiddenState.lastFrame = frame;
    return {
      id: `${this.activeSessionId}_e${atMs.toString().padStart(3, "0")}`,
      sessionId: this.activeSessionId,
      atMs,
      direction,
      payloadHex: frameToHex(frame),
      ...(observation ? { observation } : {}),
    };
  }
}
