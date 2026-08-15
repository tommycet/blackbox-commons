import type { Frame } from "./codec.js";
import type { TraceEvent } from "@blackbox/protocol-core";

export type State = "Idle" | "BallInFlight" | "AwaitingPinset" | "PinsetCycling" | "ScoreReady" | "Fault";

export type Scenario = "strike" | "spare" | "foul" | "droppedPacket" | "faultRecovery";

export interface ScenarioResult {
  scenario: Scenario;
  events: TraceEvent[];
}

export class SyntheticController {
  private state: State = "Idle";
  private seed: number;
  private hiddenState: { internalCounter: number; lastFrame: Frame | null } = {
    internalCounter: 0,
    lastFrame: null,
  };

  constructor(seed: number = 42) {
    this.seed = seed;
  }

  runScenario(name: Scenario): TraceEvent[] {
    const events: TraceEvent[] = [];

    switch (name) {
      case "strike":
        events.push(...this.runStrikeScenario());
        break;
      case "spare":
        events.push(...this.runSpareScenario());
        break;
      case "foul":
        events.push(...this.runFoulScenario());
        break;
      case "droppedPacket":
        events.push(...this.runDroppedPacketScenario());
        break;
      case "faultRecovery":
        events.push(...this.runFaultRecoveryScenario());
        break;
      default:
        throw new Error(`Unknown scenario: ${name}`);
    }

    return events;
  }

  runProbe(events: TraceEvent[]): TraceEvent[] {
    const results: TraceEvent[] = [];
    for (const event of events) {
      const processed = this.processEvent(event);
      if (processed) {
        results.push(processed);
      }
    }
    return results;
  }

  private processEvent(event: TraceEvent): TraceEvent | null {
    this.hiddenState.internalCounter++;
    return {
      timestamp: event.timestamp + 1,
      direction: "observation",
      label: "cycle_complete",
    };
  }

  private runStrikeScenario(): TraceEvent[] {
    const events: TraceEvent[] = [];
    let timestamp = 0;

    this.state = "Idle";
    events.push({ timestamp: timestamp++, direction: "tx", label: "controller_reset" });

    this.state = "BallInFlight";
    events.push({ timestamp: timestamp++, direction: "rx", label: "ball_detected" });

    this.state = "AwaitingPinset";
    events.push({ timestamp: timestamp++, direction: "tx", label: "pinset_ready" });

    this.state = "PinsetCycling";
    events.push({ timestamp: timestamp++, direction: "tx", label: "pinset_cycling" });

    this.state = "ScoreReady";
    events.push({ timestamp: timestamp++, direction: "observation", label: "strike_called" });

    this.state = "Idle";
    events.push({ timestamp: timestamp++, direction: "observation", label: "cycle_complete" });

    return events;
  }

  private runSpareScenario(): TraceEvent[] {
    const events: TraceEvent[] = [];
    let timestamp = 0;

    this.state = "Idle";
    events.push({ timestamp: timestamp++, direction: "tx", label: "controller_reset" });

    this.state = "BallInFlight";
    events.push({ timestamp: timestamp++, direction: "rx", label: "ball_detected_first" });

    this.state = "AwaitingPinset";
    events.push({ timestamp: timestamp++, direction: "tx", label: "pinset_ready_first" });

    this.state = "PinsetCycling";
    events.push({ timestamp: timestamp++, direction: "tx", label: "pinset_cycling_first" });

    this.state = "BallInFlight";
    events.push({ timestamp: timestamp++, direction: "rx", label: "ball_detected_second" });

    this.state = "ScoreReady";
    events.push({ timestamp: timestamp++, direction: "observation", label: "spare_called" });

    this.state = "Idle";
    events.push({ timestamp: timestamp++, direction: "observation", label: "cycle_complete" });

    return events;
  }

  private runFoulScenario(): TraceEvent[] {
    const events: TraceEvent[] = [];
    let timestamp = 0;

    this.state = "Idle";
    events.push({ timestamp: timestamp++, direction: "tx", label: "controller_reset" });

    this.state = "BallInFlight";
    events.push({ timestamp: timestamp++, direction: "rx", label: "ball_detected" });

    this.state = "Fault";
    events.push({ timestamp: timestamp++, direction: "observation", label: "foul_detected" });

    this.state = "Idle";
    events.push({ timestamp: timestamp++, direction: "observation", label: "cycle_complete" });

    return events;
  }

  private runDroppedPacketScenario(): TraceEvent[] {
    const events: TraceEvent[] = [];
    let timestamp = 0;

    this.state = "Idle";
    events.push({ timestamp: timestamp++, direction: "tx", label: "controller_reset" });

    this.state = "BallInFlight";
    events.push({ timestamp: timestamp++, direction: "rx", label: "ball_detected" });

    this.state = "AwaitingPinset";
    events.push({ timestamp: timestamp++, direction: "tx", label: "pinset_ready" });

    this.state = "PinsetCycling";
    events.push({ timestamp: timestamp++, direction: "tx", label: "pinset_cycling" });

    this.state = "Idle";
    events.push({ timestamp: timestamp++, direction: "observation", label: "cycle_complete" });

    return events;
  }

  private runFaultRecoveryScenario(): TraceEvent[] {
    const events: TraceEvent[] = [];
    let timestamp = 0;

    this.state = "Idle";
    events.push({ timestamp: timestamp++, direction: "tx", label: "controller_reset" });

    this.state = "BallInFlight";
    events.push({ timestamp: timestamp++, direction: "rx", label: "ball_detected" });

    this.state = "Fault";
    events.push({ timestamp: timestamp++, direction: "observation", label: "sensor_fault" });

    this.state = "Idle";
    events.push({ timestamp: timestamp++, direction: "tx", label: "fault_clear" });

    this.state = "BallInFlight";
    events.push({ timestamp: timestamp++, direction: "rx", label: "ball_detected_retry" });

    this.state = "ScoreReady";
    events.push({ timestamp: timestamp++, direction: "observation", label: "retry_success" });

    this.state = "Idle";
    events.push({ timestamp: timestamp++, direction: "observation", label: "cycle_complete" });

    return events;
  }

  getScenarioFixtures(): Record<Scenario, ScenarioResult> {
    return {
      strike: { scenario: "strike", events: this.runScenario("strike") },
      spare: { scenario: "spare", events: this.runScenario("spare") },
      foul: { scenario: "foul", events: this.runScenario("foul") },
      droppedPacket: { scenario: "droppedPacket", events: this.runScenario("droppedPacket") },
      faultRecovery: { scenario: "faultRecovery", events: this.runScenario("faultRecovery") },
    };
  }
}
