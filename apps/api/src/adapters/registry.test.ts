import { describe, expect, it } from "vitest";
import { ZeroGRegistryAdapter } from "./registry.js";
const capsule = { schemaVersion: 1 as const, controllerFamily: "Candlepin-2008" as const, states: ["Idle"], transitions: [], safeCommandHexes: [], heldOutAccuracy: 0.9, unsafeCommandRate: 0, humanConfirmedTransitionCount: 4, signerAddress: "0x0000000000000000000000000000000000000001" };
describe("0G registry payload", () => { it("builds a transaction for 0G mainnet", async () => { const payload = await new ZeroGRegistryAdapter("0x0000000000000000000000000000000000001666").buildPublishPayload(capsule, "0g://root"); expect(payload.chainId).toBe(16661); expect(payload.to).toMatch(/^0x/); expect(payload.data).toMatch(/^0x/); }); });
