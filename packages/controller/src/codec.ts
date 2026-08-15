import type { TraceEvent } from "@blackbox/protocol-core";

export type Opcode = "IDLE" | "BALL_IN_FLIGHT" | "AWAITING_PINSET" | "PINSET_CYCLING" | "SCORE_READY" | "FAULT" | "RESET";

export interface Frame {
  opcode: Opcode;
  payloadLength: number;
  payload: number[];
  checksum: number;
}

export function computeChecksum(opcode: Opcode, payload: number[]): number {
  let sum = opcode.charCodeAt(0);
  for (const byte of payload) {
    sum = (sum + byte) % 256;
  }
  return sum;
}

export function encodeFrame(opcode: Opcode, payload: number[] = []): Frame {
  const checksum = computeChecksum(opcode, payload);
  return {
    opcode,
    payloadLength: payload.length,
    payload,
    checksum,
  };
}

export function encodeTraceEvent(event: TraceEvent): Frame {
  const directionValue = ["rx", "tx", "observation"].indexOf(event.direction);
  const payload = [
    (event.timestamp >> 24) & 0xff,
    (event.timestamp >> 16) & 0xff,
    (event.timestamp >> 8) & 0xff,
    event.timestamp & 0xff,
    directionValue,
    event.label.length & 0xff,
  ];
  for (let i = 0; i < event.label.length; i++) {
    payload.push(event.label.charCodeAt(i));
  }
  return encodeFrame("IDLE", payload);
}
