import { FieldColorModeId, VizOrientation } from '@grafana/data';
import {
  BarGaugeDisplayMode,
  BarGaugeNamePlacement,
  BarGaugeSizing,
  BarGaugeValueMode,
  LegendDisplayMode,
} from '@grafana/schema';
import {
  defaultOptions,
  type Options,
} from '@grafana/schema/dist/esm/raw/composable/bargauge/panelcfg/x/BarGaugePanelCfg_types.gen';

import type { VizConfig } from '../PanelBuilders/types';
import { trafficLightThresholds } from './thresholds';

type BarGaugeVizConfig = VizConfig<Options, object>;

const baseOptions: Partial<Options> = {
  ...defaultOptions,
  orientation: VizOrientation.Horizontal,
  displayMode: BarGaugeDisplayMode.Basic,
  valueMode: BarGaugeValueMode.Color,
  namePlacement: BarGaugeNamePlacement.Auto,
  showUnfilled: true,
  sizing: BarGaugeSizing.Auto,
  minVizWidth: 8,
  minVizHeight: 16,
  maxVizHeight: 300,
  reduceOptions: { values: false, calcs: ['lastNotNull'], fields: '' },
  legend: {
    showLegend: false,
    displayMode: LegendDisplayMode.List,
    placement: 'bottom',
    calcs: [],
  },
};

const thresholds = trafficLightThresholds(60, 80, 'orange');

function barGauge(
  options: Partial<Options>,
  fieldConfig: BarGaugeVizConfig['fieldConfig'],
): BarGaugeVizConfig {
  return {
    pluginId: 'bargauge',
    pluginVersion: '10.0.0',
    options: { ...baseOptions, ...options },
    fieldConfig,
  };
}

function colorMode(
  mode: FieldColorModeId,
  withThresholds: boolean,
): BarGaugeVizConfig['fieldConfig'] {
  return {
    defaults: {
      ...(withThresholds && { thresholds }),
      color: { mode },
    },
    overrides: [],
  };
}

export const bargaugePresets = {
  /** Horizontal bars, value color from thresholds. */
  basic: barGauge({}, colorMode(FieldColorModeId.Thresholds, true)),
  /** Vertical bars, threshold color, text value. */
  basicVertical: barGauge(
    {
      orientation: VizOrientation.Vertical,
      valueMode: BarGaugeValueMode.Text,
    },
    colorMode(FieldColorModeId.Thresholds, true),
  ),
  /** Horizontal bars, gradient fill from thresholds. */
  gradient: barGauge(
    {
      displayMode: BarGaugeDisplayMode.Gradient,
      valueMode: BarGaugeValueMode.Text,
    },
    colorMode(FieldColorModeId.Thresholds, true),
  ),
  /** Horizontal, LCD style, green-yellow-red scale. */
  retroLcd: barGauge(
    { displayMode: BarGaugeDisplayMode.Lcd, valueMode: BarGaugeValueMode.Text },
    colorMode(FieldColorModeId.ContinuousGrYlRd, false),
  ),
  /** Horizontal, gradient fill, blue-yellow-red scale. */
  gradientBlueRed: barGauge(
    { displayMode: BarGaugeDisplayMode.Gradient },
    colorMode(FieldColorModeId.ContinuousBlYlRd, false),
  ),
  /** Vertical, gradient fill, no unfilled track. */
  gradientVertical: barGauge(
    {
      orientation: VizOrientation.Vertical,
      displayMode: BarGaugeDisplayMode.Gradient,
      showUnfilled: false,
    },
    colorMode(FieldColorModeId.ContinuousGrYlRd, true),
  ),
} satisfies Record<string, BarGaugeVizConfig>;
