import { VizConfigBuilders, type VizConfig } from '@grafana/query-ui';

import type { VizType } from '../sandbox/api';
import { color, num, oneOf, pickPrimitives, str, type RawProps } from './props';

export const VIZ_TYPES: readonly VizType[] = [
  'timeseries',
  'stat',
  'bargauge',
  'gauge',
  'table',
  'piechart',
  'barchart',
];

/** Panel options a script may set, per visualization. Values must be primitives. */
const ALLOWED_OPTIONS: Record<VizType, readonly string[]> = {
  timeseries: [],
  stat: ['colorMode', 'graphMode', 'textMode', 'justifyMode', 'orientation'],
  bargauge: ['displayMode', 'orientation', 'showUnfilled', 'valueMode'],
  gauge: ['showThresholdMarkers', 'showThresholdLabels'],
  table: ['showHeader'],
  piechart: ['pieType'],
  barchart: ['orientation', 'showValue', 'stacking'],
};

const ALLOWED_CUSTOM: Record<VizType, readonly string[]> = {
  timeseries: [
    'fillOpacity',
    'lineWidth',
    'gradientMode',
    'drawStyle',
    'showPoints',
    'lineInterpolation',
  ],
  stat: [],
  bargauge: [],
  gauge: [],
  table: ['align', 'cellOptions'],
  piechart: [],
  barchart: ['fillOpacity', 'lineWidth'],
};

const REDUCERS = [
  'lastNotNull',
  'last',
  'mean',
  'max',
  'min',
  'sum',
  'count',
] as const;
const LEGEND_MODES = ['list', 'table', 'hidden'] as const;
const STACK_MODES = ['none', 'normal', 'percent'] as const;

/** Props of `<Panel>` that feed the viz config, so the config can be memoized on them. */
export const VIZ_CONFIG_PROPS = [
  'viz',
  'unit',
  'min',
  'max',
  'decimals',
  'color',
  'thresholds',
  'reducer',
  'legend',
  'stack',
  'options',
  'custom',
] as const;

export function buildVizConfig(props: RawProps): VizConfig {
  const viz = oneOf(props.viz, VIZ_TYPES) ?? 'timeseries';
  const base = VizConfigBuilders[viz]().build() as VizConfig<
    Record<string, unknown>,
    Record<string, unknown>
  >;

  const options: Record<string, unknown> = {
    ...base.options,
    ...pickPrimitives(props.options, ALLOWED_OPTIONS[viz]),
  };
  const defaults: Record<string, unknown> = { ...base.fieldConfig.defaults };
  const custom: Record<string, unknown> = {
    ...(defaults.custom as object),
    ...pickPrimitives(props.custom, ALLOWED_CUSTOM[viz]),
  };

  const unit = str(props.unit, 40);
  if (unit) {
    defaults.unit = unit;
  }
  const min = num(props.min, -1e12, 1e12);
  if (min !== undefined) {
    defaults.min = min;
  }
  const max = num(props.max, -1e12, 1e12);
  if (max !== undefined) {
    defaults.max = max;
  }
  const decimals = num(props.decimals, 0, 10);
  if (decimals !== undefined) {
    defaults.decimals = Math.round(decimals);
  }

  const fixedColor = color(props.color);
  if (fixedColor) {
    defaults.color = { mode: 'fixed', fixedColor };
  }

  const steps = readThresholds(props.thresholds);
  if (steps) {
    defaults.thresholds = { mode: 'absolute', steps };
    if (!fixedColor) {
      defaults.color = { mode: 'thresholds' };
    }
    if (viz === 'timeseries') {
      custom.thresholdsStyle = { mode: 'dashed' };
    }
  }

  const reducer = oneOf(props.reducer, REDUCERS);
  if (reducer) {
    options.reduceOptions = {
      ...(options.reduceOptions as object),
      calcs: [reducer],
    };
  }

  const legend = oneOf(props.legend, LEGEND_MODES);
  if (legend) {
    options.legend = {
      showLegend: legend !== 'hidden',
      displayMode: legend === 'hidden' ? 'list' : legend,
      placement: 'bottom',
      calcs: legend === 'table' ? ['mean', 'max', 'lastNotNull'] : [],
    };
  }

  const stack = oneOf(props.stack, STACK_MODES);
  if (stack && viz === 'timeseries') {
    custom.stacking = { mode: stack, group: 'A' };
  }

  defaults.custom = custom;
  return { ...base, options, fieldConfig: { ...base.fieldConfig, defaults } };
}

/** Accepts `[{ value: null, color: 'green' }, { value: 80, color: 'red' }]`. */
function readThresholds(value: unknown) {
  if (!Array.isArray(value) || value.length === 0 || value.length > 10) {
    return undefined;
  }
  const steps = value.map((step, i) => ({
    value: i === 0 ? -Infinity : num((step as RawProps)?.value, -1e12, 1e12),
    color: color((step as RawProps)?.color) ?? 'text',
  }));
  return steps.every((s) => s.value !== undefined) ? steps : undefined;
}
