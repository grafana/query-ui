import { FieldColorModeId, VizOrientation } from '@grafana/data';
import { BarGaugeSizing } from '@grafana/schema';
import {
  defaultOptions,
  type Options,
} from '@grafana/schema/dist/esm/raw/composable/gauge/panelcfg/x/GaugePanelCfg_types.gen';

import type { VizConfig } from '../PanelBuilders/types';
import { trafficLightThresholds } from './thresholds';

type GaugeVizConfig = VizConfig<Options, object>;

const baseOptions: Partial<Options> = {
  ...defaultOptions,
  shape: 'gauge',
  orientation: VizOrientation.Auto,
  sizing: BarGaugeSizing.Auto,
  minVizWidth: 75,
  minVizHeight: 75,
  barWidthFactor: 0.54,
  segmentCount: 1,
  segmentSpacing: 0.3,
  barShape: 'flat',
  endpointMarker: 'point',
  textMode: 'auto',
  sparkline: true,
  showThresholdMarkers: true,
  showThresholdLabels: false,
  effects: { barGlow: false, centerGlow: false, gradient: false },
};

const neonOptions: Partial<Options> = {
  ...baseOptions,
  shape: 'circle',
  barWidthFactor: 0.25,
  barShape: 'rounded',
  endpointMarker: 'glow',
  showThresholdMarkers: false,
  effects: { barGlow: true, centerGlow: true, gradient: true },
};

const thresholdFieldConfig: GaugeVizConfig['fieldConfig'] = {
  defaults: {
    thresholds: trafficLightThresholds(60, 80),
    color: { mode: FieldColorModeId.Thresholds },
  },
  overrides: [],
};

function gauge(
  options: Partial<Options>,
  fieldConfig: GaugeVizConfig['fieldConfig'],
): GaugeVizConfig {
  return { pluginId: 'gauge', pluginVersion: '10.0.0', options, fieldConfig };
}

export const gaugePresets = {
  /** Arc gauge, threshold color, with sparkline. */
  standard: gauge(baseOptions, thresholdFieldConfig),
  /** Dashed arc, threshold color, with sparkline. */
  segmented: gauge({ ...baseOptions, segmentCount: 63 }, thresholdFieldConfig),
  /** Arc gauge, green-yellow-red gradient fill. */
  gradient: gauge(
    {
      ...baseOptions,
      effects: { barGlow: false, centerGlow: false, gradient: true },
    },
    {
      defaults: { color: { mode: FieldColorModeId.ContinuousGrYlRd } },
      overrides: [],
    },
  ),
  /** Full circle, threshold color, with sparkline. */
  circle: gauge({ ...baseOptions, shape: 'circle' }, thresholdFieldConfig),
  /** Circle, rounded bar, glow effects, fixed red. */
  neon: gauge(neonOptions, {
    defaults: { color: { mode: FieldColorModeId.Fixed, fixedColor: 'red' } },
    overrides: [],
  }),
  /** Circle, 10 rounded segments, glow effects, fixed blue. */
  neonSegmented: gauge(
    { ...neonOptions, segmentCount: 10, segmentSpacing: 0.15 },
    {
      defaults: {
        color: { mode: FieldColorModeId.Fixed, fixedColor: 'blue' },
      },
      overrides: [],
    },
  ),
} satisfies Record<string, GaugeVizConfig>;
