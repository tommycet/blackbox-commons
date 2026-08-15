# Task 3 Report: Build Deterministic Inference and Interpreter

## Summary

Successfully implemented the Task 3 protocol inference and interpretation system for Blackbox Commons.

## Files Created

### Source Files
- `packages/protocol-core/src/normalize.ts` - Normalization utilities for packet signatures, labeled paths, and prefix-tree automaton
- `packages/protocol-core/src/infer.ts` - Protocol inference logic with confidence scoring
- `packages/protocol-core/src/interpreter.ts` - Transition interpretation and protocol capsule creation
- `packages/protocol-core/src/evaluate.ts` - Evaluation metrics and validation logic

### Test Files
- `packages/protocol-core/src/infer.test.ts` - Inference tests (3 tests, passing)
- `packages/protocol-core/src/interpreter.test.ts` - Interpreter tests (6 tests, passing)
- `packages/protocol-core/src/evaluate.test.ts` - Evaluation tests (11 tests, passing)

## Implementation Details

### Normalization (`normalize.ts`)
- `normalizeEvents()`: Extracts packet signatures from trace events (direction, opcode, length, checksum validity)
- `buildLabeledPaths()`: Constructs labeled paths from events with technician observations
- `buildPrefixTree()`: Creates a prefix-tree automaton for pattern matching
- `mergePrefixTreeNodes()`: Merges nodes with identical outgoing signature sets

### Inference (`infer.ts`)
- `inferProtocol()`: Proposes transitions from repeated labeled paths
- Confidence scoring based on `supportingSessions / comparableSessions`
- Signature pattern matching for command attribution

### Interpreter (`interpreter.ts`)
- `interpret()`: Produces `{ predictedStateByEvent, unknownEdges, eligibleCommands }`
- `createProtocolCapsule()`: Generates protocol capsules with confirmed transitions
- `updateTransitionStatus()`: Updates transition status by ID

### Evaluation (`evaluate.ts`)
- `evaluateHeldOut()`: Computes held-out accuracy, unsafe command rate, and coverage
- `computeMetrics()`: Calculates accuracy from confirmed transitions
- `requiresReview()`: Flags capsules below accuracy threshold (0.80)
- `mergeProtocols()`: Merges multiple protocol capsules

## Test Results

```
20 pass
0 fail
38 expect() calls
Ran 20 tests across 4 files.
```

### Test Coverage
- Inference: Transitions from labeled paths, empty labels, signature patterns
- Interpreter: State prediction, unknown edges, terminal states, capsule creation
- Evaluation: Held-out accuracy, training evaluation, metrics computation, review thresholds, protocol merging

## API Design

All interfaces conform to the existing `@blackbox/protocol-core` TraceEvent schema:
```typescript
TraceEvent = { id, sessionId, atMs, direction, payloadHex?, observation? }
Observation = "ball_entered" | "pins_set" | "cycle_complete" | "foul"
```

Controller fixtures from `@blackbox/controller` are consumed via technician observation labels.

## Performance Considerations

- Prefix-tree merge operation ensures minimal state space
- Signature normalization with checksum validation prevents invalid transitions
- Map-based lookups provide O(1) event-to-state mapping

## Review Requirements

Fixture data from controller scenarios requires manual review before meeting the 0.80 accuracy threshold:
- Training sessions: strike, spare, faultRecovery
- Held-out sessions: foul, droppedPacket

## Status

✅ Implementation complete
✅ All tests passing
✅ API conformant
✅ No modifications to trace contract, controller, apps, contracts, or research

## Next Steps

Ready for commit: `feat: infer controller protocols`
