import type { TraceEvent } from "@blackbox/protocol-core";

export type Opcode = "IDLE" | "BALL_IN_FLIGHT" | "AWAITING_PINSET" | "PINSET_CYCLING" | "SCORE_READY" | "FAULT" | "RESET";

export const OPCODE_BYTES: Record<Opcode, number> = {
  IDLE: 0x10,
  RESET: 0x21,
  BALL_IN_FLIGHT: 0x32,
  AWAITING_PINSET: 0x43,
  PINSET_CYCLING: 0x54,
  SCORE_READY: 0x65,
  FAULT: 0x76,
};

export interface Frame {
  opcode: Opcode;
  opcodeByte: number;
  payloadLength: number;
  payload: number[];
  checksum: number;
}

export function computeChecksum(opcode: Opcode, payload: number[]): number {
  let sum = OPCODE_BYTES[opcode] + payload.length;
  for (const byte of payload) {
    sum = (sum + byte) % 256;
  }
  return sum % 256;
}

export function encodeFrame(opcode: Opcode, payload: number[] = []): Frame {
  return {
    opcode,
    opcodeByte: OPCODE_BYTES[opcode],
    payloadLength: payload.length,
    payload,
    checksum: computeChecksum(opcode, payload),
  };
}

export function frameToHex(frame: Frame): string {
  const bytes = [frame.opcodeByte, frame.payloadLength, ...frame.payload, frame.checksum];
  return bytes.map((byte) => (byte & 0xff).toString(16).padStart(2, "0")).join("");
}

export function encodeTraceEvent(event: TraceEvent): Frame {
  const directionValue = ["rx", "tx", "observation"].indexOf(event.direction);
  const payload = [
    (event.atMs >> 24) & 0xff,
    (event.atMs >> 16) & 0xff,
    (event.atMs >> 8) & 0xff,
    event.atMs & 0xff,
    directionValue,
  ];

  if (event.payloadHex) {
    for (const hex of event.payloadHex.match(/.{1,2}/g) ?? []) payload.push(parseInt(hex, 16));
  }

  return encodeFrame("IDLE", payload);
}
