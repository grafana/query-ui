/**
 * The contract between a dashboard script and the host.
 *
 * Scripts import from these modules, each named after the package its exports
 * stand in for. Components map to `@grafana/ui` or query-ui components in
 * `renderer/ScriptNodes.tsx`, which validates every prop. The other exports
 * are defined inside the sandbox by `prelude.ts`. Anything not listed here is
 * rejected.
 *
 * A `@grafana/ui` export takes its component's prop names, values and
 * defaults. The host can accept fewer props or values than the component, but
 * doesn't rename them. Handlers still get plain values rather than events.
 */
export const SCRIPT_MODULES = {
  /** The JSX factory and React's hooks. */
  '@grafana/react': [
    'Fragment',
    'h',
    'useCallback',
    'useEffect',
    'useMemo',
    'useState',
  ],
  /** Layout, text and controls, each mapped to a Grafana UI component. */
  '@grafana/ui': [
    'Badge',
    'Box',
    'Button',
    'RadioButtonGroup',
    'Stack',
    'Switch',
    'Text',
  ],
  /** The panel grid, panels and data hooks, mapped to query-ui. */
  '@grafana/query-ui': [
    'GridPanelLayout',
    'GridPanelLayoutItem',
    'Panel',
    'useQuery',
    'useTimeRange',
  ],
} as const;

export type ScriptModuleName = keyof typeof SCRIPT_MODULES;

/** The module exports that render through a host component. */
export const HOST_COMPONENTS = [
  'GridPanelLayout',
  'GridPanelLayoutItem',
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
