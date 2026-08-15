import type { TraceEvent, Observation } from "./schema.js";

export interface PacketSignature {
  direction: "rx" | "tx" | "observation";
  opcode: string;
  length: number;
  checksumValid: boolean;
  nearestObservation?: Observation;
}

export function normalizeEvents(events: TraceEvent[]): {
  signatures: PacketSignature[];
  eventMap: Map<string, TraceEvent>;
} {
  const eventMap = new Map<string, TraceEvent>();
  const signatures: PacketSignature[] = [];

  for (const event of events) {
    eventMap.set(event.id, event);

    let opcode = "UNKNOWN";
    let length = 0;
    let checksumValid = false;

    if (event.payloadHex) {
      const hexBytes = event.payloadHex.match(/.{1,2}/g);
      if (hexBytes && hexBytes.length >= 2) {
        opcode = hexBytes[0];
        length = parseInt(hexBytes[1], 16) || 0;

        const payloadBytes = hexBytes.slice(2, 2 + length);
        const checksumByte = hexBytes[2 + length];
        if (checksumByte) {
          const computedChecksum = computeChecksumFromHex(opcode, payloadBytes);
          checksumValid = computedChecksum === parseInt(checksumByte, 16);
        }
      }
    }

    signatures.push({
      direction: event.direction,
      opcode,
      length,
      checksumValid,
      nearestObservation: event.observation,
    });
  }

  return { signatures, eventMap };
}

function computeChecksumFromHex(opcodeHex: string, payloadBytes: string[]): number {
  let sum = parseInt(opcodeHex, 16) || 0;
  for (const byte of payloadBytes) {
    sum = (sum + parseInt(byte, 16)) % 256;
  }
  return sum;
}

export interface LabeledPath {
  path: PacketSignature[];
  label: Observation | null;
  eventId: string;
}

export function buildLabeledPaths(
  events: TraceEvent[],
  labels: Array<{ eventId: string; observation: Observation }>,
): LabeledPath[] {
  const labeledPaths: LabeledPath[] = [];

  for (const label of labels) {
    const eventIndex = events.findIndex((e) => e.id === label.eventId);
    if (eventIndex !== -1) {
      const path = events.slice(0, eventIndex + 1);
      const { signatures } = normalizeEvents(path);
      labeledPaths.push({
        path: signatures,
        label: label.observation,
        eventId: label.eventId,
      });
    }
  }

  return labeledPaths;
}

export interface PrefixTreeNode {
  signature: PacketSignature | null;
  children: Map<string, PrefixTreeNode>;
  terminalObservation?: Observation;
  eventIds: string[];
}

export function buildPrefixTree(paths: LabeledPath[]): PrefixTreeNode {
  const root: PrefixTreeNode = {
    signature: null,
    children: new Map<string, PrefixTreeNode>(),
    eventIds: [],
  };

  for (const path of paths) {
    let currentNode = root;
    for (const sig of path.path) {
      const key = `${sig.direction}:${sig.opcode}:${sig.length}:${sig.checksumValid ? "1" : "0"}`;
      if (!currentNode.children.has(key)) {
        currentNode.children.set(key, {
          signature: sig,
          children: new Map<string, PrefixTreeNode>(),
          eventIds: [],
        });
      }
      currentNode = currentNode.children.get(key)!;
    }
    if (path.label) {
      currentNode.terminalObservation = path.label;
    }
    currentNode.eventIds.push(path.eventId);
  }

  return root;
}

export function mergePrefixTreeNodes(tree: PrefixTreeNode): PrefixTreeNode {
  const mergedChildren = new Map<string, PrefixTreeNode>();

  for (const [key, node] of tree.children) {
    const mergedChild = mergePrefixTreeNodes(node);
    mergedChildren.set(key, mergedChild);
  }

  tree.children = mergedChildren;

  const childSignatures = Array.from(tree.children.values()).map((c) => c.signature);
  const allSame = childSignatures.length > 1 && childSignatures.every((s) => JSON.stringify(s) === JSON.stringify(childSignatures[0]));

  if (allSame && childSignatures[0] !== null) {
    const mergedSignature = childSignatures[0];
    const mergedNode: PrefixTreeNode = {
      signature: mergedSignature,
      children: new Map<string, PrefixTreeNode>(),
      terminalObservation: tree.terminalObservation,
      eventIds: [...tree.eventIds],
    };

    for (const child of tree.children.values()) {
      for (const [cKey, cNode] of child.children) {
        mergedNode.children.set(cKey, cNode);
      }
      if (child.eventIds.length > 0) {
        mergedNode.eventIds.push(...child.eventIds);
      }
    }

    return mergedNode;
  }

  return tree;
}
