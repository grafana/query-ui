import { FieldType } from '@grafana/data';
import {
  AxisPlacement,
  GraphGradientMode,
  LegendDisplayMode,
  LineInterpolation,
  VisibilityMode,
} from '@grafana/schema';

import { VizConfigBuilders } from '../VizPanel/PanelBuilders/VizConfigBuilders';

/**
 * The navigator graph's default look: a filled time series with no legend and
 * no y axis, so the x axis and the selection get the room.
 */
export const defaultTimeNavigatorVizConfig = VizConfigBuilders.timeseries()
  .setOption('legend', {
    showLegend: false,
    displayMode: LegendDisplayMode.Hidden,
    placement: 'bottom',
    calcs: [],
  })
  .setCustomFieldConfig('fillOpacity', 20)
  .setCustomFieldConfig('gradientMode', GraphGradientMode.Opacity)
  .setCustomFieldConfig('lineInterpolation', LineInterpolation.Smooth)
  .setCustomFieldConfig('lineWidth', 1)
  .setCustomFieldConfig('showPoints', VisibilityMode.Never)
  // Hides the y axes only: hiding the axis in the defaults would also hide the
  // time field's x axis, which shows where the navigator is and pans it
  .setOverrides((overrides) =>
    overrides
      .matchFieldsByType(FieldType.number)
      .overrideCustomFieldConfig('axisPlacement', AxisPlacement.Hidden),
  )
  .build();
