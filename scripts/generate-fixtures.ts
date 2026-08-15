import { mkdir, writeFile } from "node:fs/promises";
import { capsuleDigest } from "@blackbox/protocol-crypto";
import type { ProtocolCapsule } from "@blackbox/protocol-core";

const capsule: ProtocolCapsule = {
  schemaVersion: 1,
  controllerFamily: "Candlepin-2008",
  states: ["Idle", "BallInFlight", "AwaitingPinset", "PinsetCycling", "ScoreReady"],
  transitions: ["t1", "t2", "t3", "t4"].map((id, index) => ({ id, fromState: ["Idle", "BallInFlight", "AwaitingPinset", "PinsetCycling"][index], eventKey: `tx:${index + 1}`, toState: ["BallInFlight", "AwaitingPinset", "PinsetCycling", "ScoreReady"][index], evidenceEventIds: [`fixture-e${index + 1}`], confidence: 0.9, status: "confirmed", commandHex: `0${index + 1}02` })),
  safeCommandHexes: ["0102", "0202", "0302", "0402"],
  heldOutAccuracy: 0.9,
  unsafeCommandRate: 0,
  humanConfirmedTransitionCount: 4,
  signerAddress: "0x0000000000000000000000000000000000000001",
};
async function main(): Promise<void> {
  const registry = { digest: capsuleDigest(JSON.stringify(capsule)), storageRoot: "fake://local-fixture", version: 1, heldOutAccuracy: 0.9, unsafeCommandRate: 0 };
  await mkdir("fixtures", { recursive: true });
  await writeFile("fixtures/published-capsule.json", `${JSON.stringify({ capsule, registry }, null, 2)}\n`);
  console.log("Wrote fixtures/published-capsule.json");
}

main().catch((error: unknown) => { console.error(error); process.exitCode = 1; });
