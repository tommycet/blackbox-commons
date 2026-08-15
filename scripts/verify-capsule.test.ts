import { expect, it } from "vitest";
import { capsuleDigest } from "@blackbox/protocol-crypto";
import { verifyCapsule } from "./verify-capsule.js";

const capsule = { schemaVersion: 1 as const, controllerFamily: "Candlepin-2008" as const, states: ["Idle"], transitions: ["t1", "t2", "t3", "t4"].map((id, index) => ({ id, fromState: `s${index}`, eventKey: `tx:${index}`, toState: `s${index + 1}`, evidenceEventIds: [`e${index}`], confidence: 0.9, status: "confirmed" as const, commandHex: `0${index + 1}02` })), safeCommandHexes: ["0102", "0202", "0302", "0402"], heldOutAccuracy: 0.9, unsafeCommandRate: 0, humanConfirmedTransitionCount: 4, signerAddress: "0x0000000000000000000000000000000000000001" };
it("rejects a capsule whose digest differs from registry metadata", async () => { await expect(verifyCapsule(capsule, { digest: "00", storageRoot: "0g://root", version: 1, heldOutAccuracy: 0.9, unsafeCommandRate: 0 })).rejects.toThrow("digest mismatch"); });
it("verifies matching gated metadata", async () => { await expect(verifyCapsule(capsule, { digest: capsuleDigest(JSON.stringify(capsule)), storageRoot: "0g://root", version: 1, heldOutAccuracy: 0.9, unsafeCommandRate: 0 })).resolves.toBeUndefined(); });
