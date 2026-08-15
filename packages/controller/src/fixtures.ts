import { SyntheticController } from "./controller.js";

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
