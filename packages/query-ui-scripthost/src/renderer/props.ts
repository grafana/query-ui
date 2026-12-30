import type { DataQuery } from '@grafana/schema';

import type { ScriptNode, ScriptQuery } from '../sandbox/api';

/**
 * Prop readers for values coming out of the sandbox. Each one returns
 * `undefined` for anything that isn't exactly the expected shape, so a host
 * component only ever sees values it was written to handle.
 */
export type RawProps = Record<string, unknown>;

export function str(value: unknown, maxLength = 500): string | undefined {
  return typeof value === 'string' ? value.slice(0, maxLength) : undefined;
}

export function num(
  value: unknown,
  min: number,
  max: number,
): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return undefined;
  }
  return Math.min(max, Math.max(min, value));
}

export function bool(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}

export function oneOf<T extends string>(
  value: unknown,
  allowed: readonly T[],
): T | undefined {
  return allowed.includes(value as T) ? (value as T) : undefined;
}

/** CSS color names and hex values only, so a color can't carry `url()` or other CSS. */
export function color(value: unknown): string | undefined {
  const s = str(value, 32);
  return s && /^(#[0-9a-f]{3,8}|[a-z][a-z-]*)$/i.test(s) ? s : undefined;
}

const CSS_SIZE =
  /^(0|\d{1,4}(\.\d{1,3})?(px|%|em|rem|ch|vw|vh)|auto|none|min-content|max-content|fit-content)$/;

/**
 * Theme spacing units as a number, as in @grafana/ui, or one plain CSS length
 * or sizing keyword. Functions such as `calc()` and `url()` don't pass.
 */
export function cssSize(value: unknown): number | string | undefined {
  const s = str(value, 32);
  return s !== undefined && CSS_SIZE.test(s) ? s : num(value, 0, 1000);
}

export type FlexBasis = 'auto' | 'initial' | '0' | `${number}%` | `${number}px`;

export function flexBasis(value: unknown): FlexBasis | undefined {
  const s = str(value, 32);
  return s && /^(auto|initial|0|\d{1,4}(\.\d{1,3})?(px|%))$/.test(s)
    ? (s as FlexBasis)
    : undefined;
}

export type Flex =
  | number
  | `${number}`
  | `${number} ${number}`
  | `${number} ${number} ${FlexBasis}`;

/** A flex-grow number, or a `grow`, `grow shrink` or `grow shrink basis` string. */
export function flex(value: unknown): Flex | undefined {
  const s = str(value, 64);
  if (s === undefined) {
    return num(value, 0, 10);
  }
  const [grow, shrink, basis, ...rest] = s.split(' ');
  const factor = (v?: string) =>
    v === undefined || /^\d{1,2}(\.\d{1,3})?$/.test(v);
  return grow !== undefined &&
    factor(grow) &&
    factor(shrink) &&
    (basis === undefined || flexBasis(basis) !== undefined) &&
    rest.length === 0
    ? (s as Flex)
    : undefined;
}

const BREAKPOINTS = ['sm', 'md', 'lg', 'xl', 'xxl'] as const;

type Breakpoint = 'xs' | (typeof BREAKPOINTS)[number];

/** A value, or @grafana/ui's responsive form of it. */
export type Responsive<T> = T | ({ xs: T } & Partial<Record<Breakpoint, T>>);

/**
 * Reads a value, or @grafana/ui's responsive form `{ xs, sm, md, lg, xl, xxl }`,
 * with `read`. The responsive form needs a valid `xs`; other breakpoints with
 * invalid values are dropped.
 */
export function responsive<T>(
  value: unknown,
  read: (v: unknown) => T | undefined,
): Responsive<T> | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return read(value);
  }
  const xs = read((value as RawProps).xs);
  if (xs === undefined) {
    return undefined;
  }
  const out: { xs: T } & Partial<Record<Breakpoint, T>> = { xs };
  for (const bp of BREAKPOINTS) {
    const v = read((value as RawProps)[bp]);
    if (v !== undefined) {
      out[bp] = v;
    }
  }
  return out;
}

export function isFnRef(value: unknown): value is { $fn: string } {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { $fn?: unknown }).$fn === 'string'
  );
}

export function isNodesRef(value: unknown): value is { $nodes: ScriptNode[] } {
  return (
    typeof value === 'object' &&
    value !== null &&
    Array.isArray((value as { $nodes?: unknown }).$nodes)
  );
}

type Primitive = string | number | boolean;

function isPrimitive(value: unknown): value is Primitive {
  return (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  );
}

/** Copies only allowlisted keys with primitive values. */
export function pickPrimitives(
  value: unknown,
  allowedKeys: readonly string[],
): Record<string, Primitive> {
  const out: Record<string, Primitive> = {};
  if (typeof value !== 'object' || value === null) {
    return out;
  }
  for (const key of allowedKeys) {
    const v = (value as RawProps)[key];
    if (isPrimitive(v)) {
      out[key] = v;
    }
  }
  return out;
}

const MAX_QUERY_JSON = 4000;

/**
 * Turns a script query into a DataQuery. The script picks the data source and
 * query fields, and the query runs with the viewer's permissions through the
 * normal data source path. JSON round-tripping drops anything that isn't data.
 * Without a data source UID from the script or the host, Grafana's default
 * data source runs the query.
 */
export function toDataQuery(
  query: ScriptQuery | undefined,
  defaultDatasourceUid?: string,
): DataQuery | undefined {
  if (typeof query !== 'object' || query === null) {
    return undefined;
  }
  const json = JSON.stringify(query);
  if (json.length > MAX_QUERY_JSON) {
    return undefined;
  }
  // refId and datasource are set by the host, after the spread.
  const { datasource, ...rest } = JSON.parse(json);
  const uid =
    typeof datasource === 'string' ? datasource : defaultDatasourceUid;
  return {
    ...rest,
    refId: 'A',
    datasource: uid ? { uid } : undefined,
  };
}
