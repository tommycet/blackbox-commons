import type { TraceEvent } from "@blackbox/protocol-core";

/**
 * Hopper-1994 codec.
 *
 * A deliberately different frame layout from Candlepin-2008 so that protocol
 * inference is exercised against a genuinely foreign device rather than a
 * renamed copy of the same wire format. Differences that matter:
 *  - opcode bytes occupy a disjoint range (0x80..0xd0)
 *  - frames are length-prefixed BEFORE the opcode, not after
 *  - the checksum is an XOR fold, not a modulo-256 sum
 */
export type HopperOpcode = "STANDBY" | "FEED_ENGAGE" | "WEIGH_SETTLE" | "DISCHARGE" | "JAM" | "PURGE";

export const HOPPER_OPCODE_BYTES: Record<HopperOpcode, number> = {
  STANDBY: 0x80,
  FEED_ENGAGE: 0x92,
  WEIGH_SETTLE: 0xa4,
  DISCHARGE: 0xb6,
  JAM: 0xc8,
  PURGE: 0xd0,
};

export interface HopperFrame {
  opcode: HopperOpcode;
  opcodeByte: number;
  payloadLength: number;
  payload: number[];
  checksum: number;
}

export function hopperChecksum(opcode: HopperOpcode, payload: number[]): number {
  let fold = HOPPER_OPCODE_BYTES[opcode] ^ (payload.length & 0xff);
  for (const byte of payload) fold ^= byte & 0xff;
  return fold & 0xff;
}

export function encodeHopperFrame(opcode: HopperOpcode, payload: number[]): HopperFrame {
  if (payload.length > 0xff) throw new Error("Hopper payloads are limited to 255 bytes");
  return {
    opcode,
    opcodeByte: HOPPER_OPCODE_BYTES[opcode],
    payloadLength: payload.length,
    payload: [...payload],
    checksum: hopperChecksum(opcode, payload),
  };
}

/** Length-prefixed wire order: [length][opcode][payload...][checksum]. */
export function hopperFrameToHex(frame: HopperFrame): string {
  return [frame.payloadLength, frame.opcodeByte, ...frame.payload, frame.checksum]
    .map((byte) => (byte & 0xff).toString(16).padStart(2, "0"))
    .join("");
}

export function encodeHopperTraceEvent(event: TraceEvent, opcode: HopperOpcode, payload: number[]): TraceEvent {
  return { ...event, payloadHex: hopperFrameToHex(encodeHopperFrame(opcode, payload)) };
}
