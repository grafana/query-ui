import { FieldColorModeId, VizOrientation } from '@grafana/data';
import {
  BigValueColorMode,
  BigValueGraphMode,
  BigValueJustifyMode,
  BigValueTextMode,
  PercentChangeColorMode,
} from '@grafana/schema';
import {
  defaultOptions,
  type Options,
} from '@grafana/schema/dist/esm/raw/composable/stat/panelcfg/x/StatPanelCfg_types.gen';

import type { VizConfig } from '../PanelBuilders/types';

type StatVizConfig = VizConfig<Options, object>;

const baseOptions: Partial<Options> = {
  ...defaultOptions,
  textMode: BigValueTextMode.Auto,
  wideLayout: true,
  justifyMode: BigValueJustifyMode.Auto,
  showPercentChange: false,
  percentChangeColorMode: PercentChangeColorMode.Standard,
  orientation: VizOrientation.Auto,
};

const thresholdFieldConfig: StatVizConfig['fieldConfig'] = {
  defaults: {
    color: { mode: FieldColorModeId.Thresholds, fixedColor: '#ad46ff' },
  },
  overrides: [],
};

const fixedBlueFieldConfig: StatVizConfig['fieldConfig'] = {
  defaults: { color: { mode: FieldColorModeId.Fixed, fixedColor: 'blue' } },
  overrides: [],
};

function stat(
  options: Partial<Options>,
  fieldConfig: StatVizConfig['fieldConfig'],
): StatVizConfig {
  return {
    pluginId: 'stat',
    pluginVersion: '10.0.0',
    options: { ...baseOptions, ...options },
    fieldConfig,
  };
}

export const statPresets = {
  /** Value color from thresholds, no sparkline. */
  thresholdValue: stat(
    { colorMode: BigValueColorMode.Value, graphMode: BigValueGraphMode.None },
    thresholdFieldConfig,
  ),
  /** Value color from thresholds, area sparkline. */
  thresholdValueSparkline: stat(
    { colorMode: BigValueColorMode.Value, graphMode: BigValueGraphMode.Area },
    thresholdFieldConfig,
  ),
  /** Background color from thresholds, no sparkline. */
  thresholdBackground: stat(
    {
      colorMode: BigValueColorMode.Background,
      graphMode: BigValueGraphMode.None,
    },
    thresholdFieldConfig,
  ),
  /** Background color from thresholds, area sparkline. */
  thresholdBackgroundSparkline: stat(
    {
      colorMode: BigValueColorMode.Background,
      graphMode: BigValueGraphMode.Area,
    },
    thresholdFieldConfig,
  ),
  /** Horizontal, value color from thresholds, no sparkline. */
  horizontalThresholdValue: stat(
    {
      orientation: VizOrientation.Horizontal,
      colorMode: BigValueColorMode.Value,
      graphMode: BigValueGraphMode.None,
    },
    thresholdFieldConfig,
  ),
  /** Horizontal, value color from thresholds, area sparkline. */
  horizontalThresholdValueSparkline: stat(
    {
      orientation: VizOrientation.Horizontal,
      colorMode: BigValueColorMode.Value,
      graphMode: BigValueGraphMode.Area,
    },
    thresholdFieldConfig,
  ),
  /** Horizontal, name and value, area sparkline, single color. */
  wideList: stat(
    {
      orientation: VizOrientation.Horizontal,
      textMode: BigValueTextMode.ValueAndName,
      colorMode: BigValueColorMode.None,
      graphMode: BigValueGraphMode.Area,
    },
    fixedBlueFieldConfig,
  ),
  /** Compact horizontal list, centered, name and value, sparkline. */
  list: stat(
    {
      orientation: VizOrientation.Horizontal,
      textMode: BigValueTextMode.ValueAndName,
      wideLayout: false,
      colorMode: BigValueColorMode.None,
      graphMode: BigValueGraphMode.Area,
      justifyMode: BigValueJustifyMode.Center,
    },
    fixedBlueFieldConfig,
  ),
} satisfies Record<string, StatVizConfig>;
