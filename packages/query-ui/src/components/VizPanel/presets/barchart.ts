import { FieldColorModeId } from '@grafana/data';
import {
  GraphGradientMode,
  StackingMode,
  VisibilityMode,
} from '@grafana/schema';
import type {
  FieldConfig,
  Options,
} from '@grafana/schema/dist/esm/raw/composable/barchart/panelcfg/x/BarChartPanelCfg_types.gen';

import type { VizConfig } from '../PanelBuilders/types';

type BarChartVizConfig = VizConfig<Options, FieldConfig>;

const classicOptions: Partial<Options> = {
  xTickLabelSpacing: 100,
  groupWidth: 0.8,
  barWidth: 0.95,
  barRadius: 0.05,
  xField: 'time',
  stacking: StackingMode.None,
  showValue: VisibilityMode.Never,
};

const hueOptions: Partial<Options> = {
  xTickLabelSpacing: 100,
  groupWidth: 0.8,
  barWidth: 0.9,
  barRadius: 0,
  stacking: StackingMode.None,
  xField: 'time',
};

const classicFieldConfig: BarChartVizConfig['fieldConfig'] = {
  defaults: {
    custom: {
      lineWidth: 0,
      fillOpacity: 100,
      gradientMode: GraphGradientMode.None,
    },
    color: { mode: FieldColorModeId.PaletteClassic },
  },
  overrides: [],
};

const hueCustom: Partial<FieldConfig> = {
  lineWidth: 1,
  fillOpacity: 100,
  gradientMode: GraphGradientMode.Hue,
};

function barChart(
  options: Partial<Options>,
  fieldConfig: BarChartVizConfig['fieldConfig'],
): BarChartVizConfig {
  return {
    pluginId: 'barchart',
    pluginVersion: '10.0.0',
    options,
    fieldConfig,
  };
}

export const barchartPresets = {
  /** Classic palette, solid bars. */
  paletteClassic: barChart(classicOptions, classicFieldConfig),
  /** Classic palette, solid bars stacked. Needs more than one number field. */
  paletteClassicStacked: barChart(
    { ...classicOptions, stacking: StackingMode.Normal },
    classicFieldConfig,
  ),
  /** Fixed purple bars with a hue gradient. */
  fixedPurpleHue: barChart(hueOptions, {
    defaults: {
      custom: hueCustom,
      color: { mode: FieldColorModeId.Fixed, fixedColor: '#ad46ff' },
    },
    overrides: [],
  }),
  /** Viridis color scheme with a hue gradient. */
  viridisHue: barChart(hueOptions, {
    defaults: {
      custom: hueCustom,
      color: { mode: FieldColorModeId.ContinuousViridis },
    },
    overrides: [],
  }),
} satisfies Record<string, BarChartVizConfig>;
