import { SyntheticController } from "./controller.js";
import { HopperController } from "./controller.hopper.js";

export function getTrainingFixtures(): Record<string, any> {
  const controller = new SyntheticController(42);
  const fixtures = controller.getScenarioFixtures();
  
  return {
    training_sessions: [
      {
        id: "training_001",
        scenario: "strike",
        events: fixtures.strike.events,
        seed: 42,
      },
      {
        id: "training_002",
        scenario: "spare",
        events: fixtures.spare.events,
        seed: 42,
      },
      {
        id: "training_003",
        scenario: "faultRecovery",
        events: fixtures.faultRecovery.events,
        seed: 42,
      },
    ],
  };
}

export function getHeldOutFixtures(): Record<string, any> {
  const controller = new SyntheticController(42);
  const fixtures = controller.getScenarioFixtures();
  
  return {
    held_out_sessions: [
      {
        scenario: "foul",
        events: fixtures.foul.events,
      },
      {
        scenario: "droppedPacket",
        events: fixtures.droppedPacket.events,
      },
    ],
  };
}

export const deterministicScenarios = {
  training: ["strike", "spare", "faultRecovery"],
  heldOut: ["foul", "droppedPacket"],
};

export function getHopperTrainingFixtures(): Record<string, any> {
  const fixtures = new HopperController(1994).getScenarioFixtures();
  return {
    training_sessions: [
      { id: "hopper_training_001", scenario: "nominalBatch", events: fixtures.nominalBatch.events, seed: 1994 },
      { id: "hopper_training_002", scenario: "jamClear", events: fixtures.jamClear.events, seed: 1994 },
      { id: "hopper_training_003", scenario: "purgeCycle", events: fixtures.purgeCycle.events, seed: 1994 },
    ],
  };
}

export function getHopperHeldOutFixtures(): Record<string, any> {
  const fixtures = new HopperController(1994).getScenarioFixtures();
  return {
    held_out_sessions: [
      { scenario: "shortWeight", events: fixtures.shortWeight.events },
      { scenario: "sensorGlitch", events: fixtures.sensorGlitch.events },
    ],
  };
}
