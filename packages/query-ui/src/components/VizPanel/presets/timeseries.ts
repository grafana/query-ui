import { type FieldColor, FieldColorModeId } from '@grafana/data';
import {
  GraphDrawStyle,
  GraphGradientMode,
  LineInterpolation,
  StackingMode,
  VisibilityMode,
} from '@grafana/schema';
import type {
  FieldConfig,
  Options,
} from '@grafana/schema/dist/esm/raw/composable/timeseries/panelcfg/x/TimeSeriesPanelCfg_types.gen';

import type { DeepPartial, VizConfig } from '../PanelBuilders/types';
import { trafficLightThresholds } from './thresholds';

type TimeSeriesVizConfig = VizConfig<Options, FieldConfig>;
type TimeSeriesFieldConfig = TimeSeriesVizConfig['fieldConfig'];

/**
 * Grafana's time series defaults for the style properties presets change, so
 * each preset fully describes its look instead of inheriting earlier values.
 */
const styleDefaults: DeepPartial<FieldConfig> = {
  drawStyle: GraphDrawStyle.Line,
  lineInterpolation: LineInterpolation.Linear,
  lineWidth: 1,
  fillOpacity: 0,
  gradientMode: GraphGradientMode.None,
  stacking: { mode: StackingMode.None, group: 'A' },
  barWidthFactor: 0.6,
  lineStyle: { fill: 'solid' },
};

const singleSeriesColor: FieldColor = {
  mode: FieldColorModeId.PaletteClassic,
  seriesBy: 'last',
};

const multiSeriesColor: FieldColor = {
  mode: FieldColorModeId.PaletteClassic,
  seriesBy: 'max',
};

function timeSeries(fieldConfig: TimeSeriesFieldConfig): TimeSeriesVizConfig {
  return {
    pluginId: 'timeseries',
    pluginVersion: '10.0.0',
    options: {},
    fieldConfig: {
      defaults: {
        ...fieldConfig.defaults,
        custom: { ...styleDefaults, ...fieldConfig.defaults.custom },
      },
      overrides: fieldConfig.overrides,
    },
  };
}

function multiStacked(mode: StackingMode): TimeSeriesVizConfig {
  return timeSeries({
    defaults: {
      custom: {
        stacking: { mode, group: 'A' },
        lineWidth: 2,
        fillOpacity: 50,
        showPoints: VisibilityMode.Always,
        pointSize: 1,
        barWidthFactor: 0.9,
      },
      color: multiSeriesColor,
    },
    overrides: [],
  });
}

export const timeseriesPresets = {
  /** Single series line with an opacity fill. */
  lineFill: timeSeries({
    defaults: {
      custom: {
        fillOpacity: 27,
        gradientMode: GraphGradientMode.Opacity,
        showPoints: VisibilityMode.Auto,
        pointSize: 5,
      },
      color: singleSeriesColor,
    },
    overrides: [],
  }),
  /** Single series line with a hue gradient fill. */
  lineHue: timeSeries({
    defaults: {
      custom: {
        fillOpacity: 57,
        gradientMode: GraphGradientMode.Hue,
        showPoints: VisibilityMode.Auto,
        pointSize: 5,
      },
      color: singleSeriesColor,
    },
    overrides: [],
  }),
  /** Single series line colored by the green-yellow-red scheme. */
  lineScheme: timeSeries({
    defaults: {
      custom: {
        lineWidth: 2,
        fillOpacity: 17,
        gradientMode: GraphGradientMode.Scheme,
        showPoints: VisibilityMode.Auto,
        pointSize: 3,
      },
      color: { mode: FieldColorModeId.ContinuousGrYlRd, seriesBy: 'last' },
    },
    overrides: [],
  }),
  /** Smooth single series line colored by the blue-yellow-red scheme. */
  smoothScheme: timeSeries({
    defaults: {
      custom: {
        lineInterpolation: LineInterpolation.Smooth,
        lineWidth: 2,
        fillOpacity: 19,
        gradientMode: GraphGradientMode.Scheme,
        showPoints: VisibilityMode.Never,
        pointSize: 5,
      },
      color: { mode: FieldColorModeId.ContinuousBlYlRd, seriesBy: 'last' },
    },
    overrides: [],
  }),
  /** Dashed single series line colored by thresholds. */
  dashedThreshold: timeSeries({
    defaults: {
      custom: {
        fillOpacity: 39,
        gradientMode: GraphGradientMode.Scheme,
        showPoints: VisibilityMode.Never,
        pointSize: 5,
        lineStyle: { fill: 'dash', dash: [10, 10] },
      },
      color: { mode: FieldColorModeId.Thresholds, seriesBy: 'last' },
    },
    overrides: [],
  }),
  /** Single series line colored by percentage thresholds. */
  thresholdScheme: timeSeries({
    defaults: {
      custom: {
        fillOpacity: 27,
        gradientMode: GraphGradientMode.Scheme,
        showPoints: VisibilityMode.Auto,
        pointSize: 3,
      },
      color: { mode: FieldColorModeId.Thresholds, seriesBy: 'last' },
      thresholds: trafficLightThresholds(40, 60),
    },
    overrides: [],
  }),
  /** Single series step line with an opacity fill. */
  stepFill: timeSeries({
    defaults: {
      custom: {
        lineInterpolation: LineInterpolation.StepBefore,
        lineWidth: 2,
        fillOpacity: 25,
        gradientMode: GraphGradientMode.Opacity,
        showPoints: VisibilityMode.Never,
        pointSize: 5,
      },
      color: singleSeriesColor,
    },
    overrides: [],
  }),
  /** Single series bars with a hue gradient. Best with few data points. */
  bars: timeSeries({
    defaults: {
      custom: {
        drawStyle: GraphDrawStyle.Bars,
        fillOpacity: 70,
        gradientMode: GraphGradientMode.Hue,
        showPoints: VisibilityMode.Auto,
        pointSize: 5,
      },
      color: singleSeriesColor,
    },
    overrides: [],
  }),
  /** Single series bars colored by the green-yellow-red scheme. Best with few data points. */
  barsScheme: timeSeries({
    defaults: {
      custom: {
        drawStyle: GraphDrawStyle.Bars,
        fillOpacity: 70,
        gradientMode: GraphGradientMode.Scheme,
        showPoints: VisibilityMode.Auto,
        pointSize: 5,
      },
      color: { mode: FieldColorModeId.ContinuousGrYlRd, seriesBy: 'last' },
    },
    overrides: [],
  }),
  /** Multiple series as lines with small, always visible points. */
  linesWithPoints: timeSeries({
    defaults: {
      custom: {
        showPoints: VisibilityMode.Always,
        pointSize: 1,
        barWidthFactor: 0.9,
      },
      color: multiSeriesColor,
    },
    overrides: [],
  }),
  /** Multiple series as stacked lines with a fill. */
  stackedLines: multiStacked(StackingMode.Normal),
  /** Multiple series as lines stacked to 100%. */
  stackedPercent: multiStacked(StackingMode.Percent),
  /** Multiple series as stacked bars. Best with few data points. */
  stackedBars: timeSeries({
    defaults: {
      custom: {
        stacking: { mode: StackingMode.Normal, group: 'A' },
        drawStyle: GraphDrawStyle.Bars,
        fillOpacity: 68,
        showPoints: VisibilityMode.Always,
        pointSize: 1,
        barWidthFactor: 0.9,
      },
      color: multiSeriesColor,
    },
    overrides: [],
  }),
} satisfies Record<string, TimeSeriesVizConfig>;
