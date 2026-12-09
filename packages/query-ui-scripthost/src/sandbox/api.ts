/**
 * The contract between a dashboard script and the host.
 *
 * Scripts import these names from `@grafana/dashboard`. Each host component
 * maps to a query-ui or @grafana/ui component in `renderer/components.tsx`,
 * which validates every prop. Anything not listed here is rejected.
 */
export const HOST_COMPONENTS = [
  'Grid',
  'GridItem',
  'Stack',
  'Box',
  'Text',
  'Badge',
  'Button',
  'RadioButtonGroup',
  'Switch',
  'Panel',
] as const;

export type HostComponentName = (typeof HOST_COMPONENTS)[number];

export type VizType =
  | 'timeseries'
  | 'stat'
  | 'bargauge'
  | 'gauge'
  | 'table'
  | 'piechart'
  | 'barchart';

/** A data query. `datasource` is a data source UID; the rest is passed to the data source as-is. */
export interface ScriptQuery {
  datasource?: string;
  [key: string]: unknown;
}

/** What `useQuery` returns inside the sandbox: a reduced view of the data, never raw frames. */
export interface ScriptQueryResult {
  state: 'loading' | 'done' | 'error';
  error?: string;
  series: ScriptSeries[];
}

export interface ScriptSeries {
  name: string;
  labels: Record<string, string>;
  last: number | null;
  mean: number | null;
  min: number | null;
  max: number | null;
}

export interface ScriptHostContext {
  timeRange: { from: string; to: string };
}

/** Serialized element tree that the sandbox returns from `__render`. */
export type ScriptNode = string | ScriptElement;

export interface ScriptElement {
  type: string;
  key?: string;
  props: Record<string, unknown>;
  children: ScriptNode[];
}

export interface ScriptRenderOutput {
  tree: ScriptNode[];
  queries: Record<string, ScriptQuery>;
}
