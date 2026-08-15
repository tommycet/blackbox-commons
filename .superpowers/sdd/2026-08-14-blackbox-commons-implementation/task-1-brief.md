## Task 1: Create Workspace and Protocol Contracts

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`
- Create: `packages/protocol-core/package.json`
- Create: `packages/protocol-core/src/schema.ts`, `packages/protocol-core/src/index.ts`
- Test: `packages/protocol-core/src/schema.test.ts`

**Produces:** `TraceEvent`, `CandidateTransition`, `ProtocolCapsule`, `ProtocolMetrics`, and Zod schemas exported from `@blackbox/protocol-core`.

- [ ] Write the failing test.

```ts
it("rejects a safe command without a confirmed transition", () => {
  expect(() => protocolCapsuleSchema.parse({
    schemaVersion: 1,
    controllerFamily: "Candlepin-2008",
    states: ["s0"],
    transitions: [{ id: "t1", status: "proposed", commandHex: "AA03" }],
    safeCommandHexes: ["AA03"],
    heldOutAccuracy: 0.9,
    unsafeCommandRate: 0,
    humanConfirmedTransitionCount: 4,
    signerAddress: "0x0000000000000000000000000000000000000001",
  })).toThrow();
});
```

- [ ] Run: `pnpm --filter @blackbox/protocol-core test schema.test.ts` — expect failure because the workspace does not exist.
- [ ] Implement schemas with `direction` = `rx | tx | observation`, `status` = `proposed | confirmed | rejected | uncertain`, and a refinement from each safe command to a confirmed transition.
- [ ] Run the same test — expect pass.
- [ ] Commit: `git add package.json pnpm-workspace.yaml tsconfig.base.json packages/protocol-core && git commit -m "feat: add protocol schemas"`.

