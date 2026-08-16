export { SyntheticController } from "./controller.js";
export type { State, Scenario, ScenarioResult } from "./controller.js";

export { encodeFrame, encodeTraceEvent, computeChecksum, frameToHex, OPCODE_BYTES } from "./codec.js";
export type { Frame, Opcode } from "./codec.js";

export { getTrainingFixtures, getHeldOutFixtures, deterministicScenarios, getHopperTrainingFixtures, getHopperHeldOutFixtures } from "./fixtures.js";
export type { TraceEvent } from "@blackbox/protocol-core";

export { HopperController } from "./controller.hopper.js";
export type { HopperState, HopperScenario, HopperScenarioResult } from "./controller.hopper.js";

export { encodeHopperFrame, encodeHopperTraceEvent, hopperChecksum, hopperFrameToHex, HOPPER_OPCODE_BYTES } from "./codec.hopper.js";
export type { HopperFrame, HopperOpcode } from "./codec.hopper.js";
