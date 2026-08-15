import { describe, expect, it } from "vitest";
import { HOPPER_OPCODE_BYTES, encodeHopperFrame, hopperChecksum, hopperFrameToHex } from "./codec.hopper.js";
import { OPCODE_BYTES } from "./codec.js";

describe("Hopper-1994 codec", () => {
  it("uses opcode bytes disjoint from Candlepin-2008", () => {
    const candlepin = new Set(Object.values(OPCODE_BYTES));
    for (const byte of Object.values(HOPPER_OPCODE_BYTES)) expect(candlepin.has(byte)).toBe(false);
  });

  it("emits length-prefixed frames, unlike the opcode-first Candlepin layout", () => {
    const hex = hopperFrameToHex(encodeHopperFrame("FEED_ENGAGE", [0x01, 0x02]));
    expect(hex.slice(0, 2)).toBe("02");
    expect(hex.slice(2, 4)).toBe("92");
  });

  it("folds the checksum with XOR rather than a modulo sum", () => {
    expect(hopperChecksum("STANDBY", [0xff, 0x0f])).toBe(0x80 ^ 0x02 ^ 0xff ^ 0x0f);
    expect(hopperChecksum("PURGE", [])).toBe(0xd0);
  });

  it("round-trips every opcode into a well-formed hex frame", () => {
    for (const opcode of Object.keys(HOPPER_OPCODE_BYTES) as Array<keyof typeof HOPPER_OPCODE_BYTES>) {
      const hex = hopperFrameToHex(encodeHopperFrame(opcode, [0x07]));
      expect(hex).toMatch(/^[0-9a-f]{8}$/);
      expect(hex.slice(2, 4)).toBe(HOPPER_OPCODE_BYTES[opcode].toString(16));
    }
  });

  it("rejects an oversized payload", () => {
    expect(() => encodeHopperFrame("JAM", new Array(256).fill(0))).toThrow("255 bytes");
  });
});
