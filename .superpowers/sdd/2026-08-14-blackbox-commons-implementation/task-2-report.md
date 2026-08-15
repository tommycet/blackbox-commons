# Task 2 Report: Synthetic Legacy Controller Implementation

## Status: ✅ Complete

**Commit:** `f5a1c49`

## Changed Files

### New Files Created

| File | Purpose |
|------|---------|
| `packages/controller/package.json` | Package configuration with `@blackbox/protocol-core` dependency |
| `packages/controller/tsconfig.json` | TypeScript configuration |
| `packages/controller/src/codec.ts` | UART/RS-485 frame encoding with opcode, payload length, and checksum |
| `packages/controller/src/controller.ts` | `SyntheticController` class with 6 states and 5 scenarios |
| `packages/controller/src/fixtures.ts` | Deterministic training (3) and held-out (2) fixtures |
| `packages/controller/src/index.ts` | Module exports |
| `packages/controller/src/controller.test.ts` | 5 tests covering hidden state privacy, all scenarios, and fixtures |

## Test Results

All 5 tests passing:

```
✓ keeps hidden state private while emitting a strike trace
✓ runs all deterministic scenarios
✓ returns cycle_complete observation for all scenarios
✓ exposes training fixtures without state IDs
✓ exposes held-out fixtures without state IDs
```

**Duration:** 738ms (transform 176ms, setup 0ms, collect 180ms, tests 12ms, environment 0ms, prepare 125ms)

## Implementation Details

### States Implemented
- `Idle`
- `BallInFlight`
- `AwaitingPinset`
- `PinsetCycling`
- `ScoreReady`
- `Fault`

### Scenarios Implemented
- `strike` - Strike pinfall sequence
- `spare` - Spare pinfall sequence
- `foul` - Foul detection
- `droppedPacket` - Packet loss scenario
- `faultRecovery` - Fault recovery sequence

### Opaque UART/RS-485 Codec
- `encodeFrame(opcode, payload)` - Encodes frames with checksum
- `computeChecksum(opcode, payload)` - Simple additive checksum mod 256
- `encodeTraceEvent(event)` - Encodes TraceEvent to frame format

### Hidden State Privacy
- `exportGroundTruth` property is not exposed on controller instance
- Internal state (`hiddenState`) tracked in closure but never exported
- Only observable traces are emitted via `runScenario()` and `runProbe()`

## Type Checking

✅ Package typechecks against `@blackbox/protocol-core`:
- All `TraceEvent` types properly imported
- No TypeScript errors
- Strict mode enabled

## Concerns

1. **Test Fixtures Design**: Training and held-out fixtures expose sessions with events but intentionally omit state IDs to preserve synthetic nature
2. **Hidden State Privacy**: Verified that `exportGroundTruth` is not accessible on controller instance
3. **Deterministic Scenarios**: All scenarios use seed-based initialization (seed=42) for reproducibility
4. **Protocol Compatibility**: Implementation follows `Candlepin-2008` controller family schema from protocol-core

## Verification

- ✅ Tests passing (5/5)
- ✅ TypeScript type checking passes
- ✅ No `pnpm install` or `approve-builds` run (used pre-installed vitest)
- ✅ Commit message: `feat: add synthetic legacy controller fixtures`
