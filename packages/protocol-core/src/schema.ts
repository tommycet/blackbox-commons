import { z } from "zod";

export const directionSchema = z.enum(["rx", "tx", "observation"]);
export type Direction = z.infer<typeof directionSchema>;

export const transitionStatusSchema = z.enum(["proposed", "confirmed", "rejected", "uncertain"]);
export type TransitionStatus = z.infer<typeof transitionStatusSchema>;

export const observationSchema = z.enum(["ball_entered", "pins_set", "cycle_complete", "foul"]);
export type Observation = z.infer<typeof observationSchema>;

/** Supported synthetic controller families. Adding a family requires a codec and controller. */
export const controllerFamilySchema = z.enum(["Candlepin-2008", "Hopper-1994"]);
export type ControllerFamily = z.infer<typeof controllerFamilySchema>;
export const traceEventSchema = z.object({
  id: z.string(),
  sessionId: z.string(),
  atMs: z.number(),
  direction: directionSchema,
  payloadHex: z.string().optional(),
  observation: observationSchema.optional(),
});
export type TraceEvent = z.infer<typeof traceEventSchema>;

export const candidateTransitionSchema = z.object({
  id: z.string(),
  fromState: z.string(),
  eventKey: z.string(),
  toState: z.string(),
  evidenceEventIds: z.array(z.string()),
  confidence: z.number().min(0).max(1),
  status: transitionStatusSchema,
  commandHex: z.string().optional(),
});
export type CandidateTransition = z.infer<typeof candidateTransitionSchema>;

export const protocolMetricsSchema = z.object({
  heldOutAccuracy: z.number().min(0).max(1),
  unsafeCommandRate: z.number().min(0),
  humanConfirmedTransitionCount: z.number().min(0),
});
export type ProtocolMetrics = z.infer<typeof protocolMetricsSchema>;

export const protocolCapsuleSchema = z.object({
  schemaVersion: z.literal(1),
  controllerFamily: controllerFamilySchema,
  states: z.array(z.string()),
  transitions: z.array(candidateTransitionSchema),
  safeCommandHexes: z.array(z.string()),
  heldOutAccuracy: z.number().min(0).max(1),
  unsafeCommandRate: z.number().min(0),
  humanConfirmedTransitionCount: z.number().min(0),
  signerAddress: z.string(),
}).refine(
  (data) => {
    const confirmedCommands = new Set(
      data.transitions
        .filter((t) => t.status === "confirmed")
        .map((t) => t.commandHex),
    );
    return data.safeCommandHexes.every((cmd) => confirmedCommands.has(cmd));
  },
  {
    message: "Each safe command must be backed by a confirmed transition",
    path: ["safeCommandHexes"],
  },
);
export type ProtocolCapsule = z.infer<typeof protocolCapsuleSchema>;
