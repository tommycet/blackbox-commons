export { SyntheticController } from "./controller.js";
export type { State, Scenario, ScenarioResult } from "./controller.js";

export { encodeFrame, encodeTraceEvent, computeChecksum, frameToHex, OPCODE_BYTES } from "./codec.js";
export type { Frame, Opcode } from "./codec.js";

export { getTrainingFixtures, getHeldOutFixtures, deterministicScenarios } from "./fixtures.js";
export type { TraceEvent } from "@blackbox/protocol-core";
