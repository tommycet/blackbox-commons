## Task 3: Build Deterministic Inference and Interpreter

**Files:**
- Create: `packages/protocol-core/src/normalize.ts`, `infer.ts`, `interpreter.ts`, `evaluate.ts`
- Test: `packages/protocol-core/src/infer.test.ts`, `interpreter.test.ts`, `evaluate.test.ts`

**Consumes:** traces plus technician observation labels.

**Produces:** `inferProtocol(events, labels)`, `interpret(transitions, events)`, `evaluateHeldOut(capsule, events)`.

- [ ] Write the failing inference test.

```ts
it("proposes a transition from repeated labeled paths", () => {
  const result = inferProtocol(trainingTrace, [
    { eventId: "e3", observation: "ball_entered" },
    { eventId: "e7", observation: "cycle_complete" },
  ]);
  expect(result).toContainEqual(expect.objectContaining({
    eventKey: "ball_entered", status: "proposed", confidence: expect.any(Number),
  }));
});
```

- [ ] Run: `pnpm --filter @blackbox/protocol-core test infer.test.ts` — expect failure.
- [ ] Normalize packet signatures by direction, opcode, length, checksum validity, and nearest labeled observation. Build a prefix-tree automaton and merge nodes only when outgoing signature sets match.
- [ ] Score confidence as `supportingSessions / comparableSessions`; command attribution requires a transmitted frame followed consistently by one physical outcome.
- [ ] Implement interpreter output `{ predictedStateByEvent, unknownEdges, eligibleCommands }` and evaluator output `{ heldOutAccuracy, unsafeCommandRate, coverage }`.
- [ ] Run: `pnpm --filter @blackbox/protocol-core test` — expect pass; fixture requires reviews before meeting `0.80` accuracy.
- [ ] Commit: `git add packages/protocol-core && git commit -m "feat: infer controller protocols"`.

