## Task 2: Implement Synthetic Legacy Controller

**Files:**
- Create: `packages/controller/package.json`
- Create: `packages/controller/src/codec.ts`, `packages/controller/src/controller.ts`, `packages/controller/src/fixtures.ts`, `packages/controller/src/index.ts`
- Test: `packages/controller/src/controller.test.ts`

**Consumes:** `TraceEvent`.

**Produces:** `SyntheticController`, `runScenario(name)`, `runProbe(events)`, training fixtures, held-out fixtures.

- [ ] Write the failing test.

```ts
it("keeps hidden state private while emitting a strike trace", () => {
  const controller = new SyntheticController(42);
  const trace = controller.runScenario("strike");
  expect(trace.some((event) => event.observation === "cycle_complete")).toBe(true);
  expect("exportGroundTruth" in controller).toBe(false);
});
```

- [ ] Run: `pnpm --filter @blackbox/controller test controller.test.ts` — expect failure.
- [ ] Implement states `Idle`, `BallInFlight`, `AwaitingPinset`, `PinsetCycling`, `ScoreReady`, `Fault`; encode opaque UART/RS-485-style frames using opcode, payload length, and checksum.
- [ ] Add deterministic scenarios: `strike`, `spare`, `foul`, `droppedPacket`, `faultRecovery`; expose three training sessions and two held-out sessions without state IDs.
- [ ] Run: `pnpm --filter @blackbox/controller test` — expect pass.
- [ ] Commit: `git add packages/controller && git commit -m "feat: add synthetic legacy controller"`.

