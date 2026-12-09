import { barchartPresets } from './barchart';
import { bargaugePresets } from './bargauge';
import { gaugePresets } from './gauge';
import { statPresets } from './stat';
import { timeseriesPresets } from './timeseries';

/**
 * Ready-made visualization configs, grouped by panel plugin. They match the
 * presets Grafana offers in the panel editor's visualization picker, and can
 * be passed straight to `VizPanel`'s `vizConfig` prop.
 */
export const vizConfigPresets = {
  timeseries: timeseriesPresets,
  barchart: barchartPresets,
  bargauge: bargaugePresets,
  gauge: gaugePresets,
  stat: statPresets,
};
