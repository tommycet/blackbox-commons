import { expect, it } from "vitest";
import { chainscanUrl, networkForChain, ZERO_G_GALILEO } from "./chain";

it("routes Galileo publications to the Galileo wallet chain and explorer", () => {
  expect(networkForChain(16602)).toEqual(ZERO_G_GALILEO);
  expect(chainscanUrl(`0x${"ab".repeat(32)}`, 16602)).toBe(`https://chainscan-galileo.0g.ai/tx/0x${"ab".repeat(32)}`);
});
