import { z } from "zod";

export const directionSchema = z.enum(["rx", "tx", "observation"]);
export type Direction = z.infer<typeof directionSchema>;

export const transitionStatusSchema = z.enum(["proposed", "confirmed", "rejected", "uncertain"]);
export type TransitionStatus = z.infer<typeof transitionStatusSchema>;

export const traceEventSchema = z.object({
  timestamp: z.number(),
  direction: directionSchema,
  label: z.string(),
});
export type TraceEvent = z.infer<typeof traceEventSchema>;

export const candidateTransitionSchema = z.object({
  id: z.string(),
  status: transitionStatusSchema,
  commandHex: z.string(),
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
  controllerFamily: z.literal("Candlepin-2008"),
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
