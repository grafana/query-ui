import type { ScriptElement, ScriptNode } from '../sandbox/api';

/** Depth-first list of every element of `type` in a serialized tree, including ones passed as props. */
export function findElements(
  nodes: ScriptNode[],
  type: string,
): ScriptElement[] {
  const found: ScriptElement[] = [];
  const visit = (node: ScriptNode) => {
    if (typeof node === 'string') {
      return;
    }
    if (node.type === type) {
      found.push(node);
    }
    node.children.forEach(visit);
    for (const value of Object.values(node.props)) {
      if (isNodes(value)) {
        value.$nodes.forEach(visit);
      }
    }
  };
  nodes.forEach(visit);
  return found;
}

/** All text in a serialized tree, joined in order. */
export function textOf(nodes: ScriptNode[]): string {
  return nodes
    .map((node) => (typeof node === 'string' ? node : textOf(node.children)))
    .join('');
}

/** The handler id of a function prop, as the sandbox serialized it. */
export function handlerId(
  element: ScriptElement | undefined,
  prop: string,
): string {
  const value = element?.props[prop];
  if (typeof value !== 'object' || value === null || !('$fn' in value)) {
    throw new Error(`Prop "${prop}" is not a handler`);
  }
  return String(value.$fn);
}

function isNodes(value: unknown): value is { $nodes: ScriptNode[] } {
  return (
    typeof value === 'object' &&
    value !== null &&
    Array.isArray((value as { $nodes?: unknown }).$nodes)
  );
}
