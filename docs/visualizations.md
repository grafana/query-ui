# Visualizations

This page explains how to render a Grafana panel plugin with `@grafana/query-ui`: start from a ready-made preset, adapt it to your data with `VizConfigBuilder`, and render it with `VizPanel` or `useVizPanel`.

## Contents

- [Visualization configs](#visualization-configs)
- [Presets](#presets)
  - [Time series](#time-series)
  - [Bar chart](#bar-chart)
  - [Bar gauge](#bar-gauge)
  - [Gauge](#gauge)
  - [Stat](#stat)
- [Extend a preset](#extend-a-preset)
- [Build a config from scratch](#build-a-config-from-scratch)
- [Render with VizPanel](#render-with-vizpanel)
- [Render with useVizPanel](#render-with-usevizpanel)

## Visualization configs

A `VizConfig` describes one visualization: the panel plugin id, its options, and its field config.

```ts
interface VizConfig<TOptions, TFieldConfig> {
  pluginId: string;
  pluginVersion: string;
  options: DeepPartial<TOptions>;
  fieldConfig: FieldConfigSource<DeepPartial<TFieldConfig>>;
}
```

You can get a `VizConfig` in three ways:

| Source                                              | Use when                                                         |
| --------------------------------------------------- | ---------------------------------------------------------------- |
| [`vizConfigPresets`](#presets)                      | A preset already looks the way you want.                         |
| [`VizConfigBuilder.from(preset)`](#extend-a-preset) | You want a preset's look with your own unit, min, max or colors. |
| [`VizConfigBuilders`](#build-a-config-from-scratch) | No preset is close, or you need a plugin that has no presets.    |

Options and field config you leave out get the plugin's defaults when the panel renders.

## Presets

`vizConfigPresets` holds ready-made configs, grouped by panel plugin. They match the presets Grafana offers in the panel editor's visualization picker. Pass one straight to `VizPanel`:

```tsx
import { vizConfigPresets, VizPanel } from '@grafana/query-ui';

<VizPanel title="CPU" vizConfig={vizConfigPresets.gauge.neon} data={data} />;
```

Each preset is a plain object, typed with the plugin's options and field config, so `vizConfigPresets.<PLUGIN>.` autocompletes the preset names. Treat presets as read-only: they're shared by every panel that uses them. To change one, [extend it](#extend-a-preset).

To see every preset rendered with test data, open the **Visualization presets demo** page in the demo app.

### Time series

`vizConfigPresets.timeseries`. Single-series presets suit one series; multi-series presets need two or more. Bar styles read best with few data points (about 30 or fewer).

| Preset            | Description                                           | Data          |
| ----------------- | ----------------------------------------------------- | ------------- |
| `lineFill`        | Line with an opacity fill.                            | Single series |
| `lineHue`         | Line with a hue gradient fill.                        | Single series |
| `lineScheme`      | Line colored by the green-yellow-red scheme.          | Single series |
| `smoothScheme`    | Smooth line colored by the blue-yellow-red scheme.    | Single series |
| `dashedThreshold` | Dashed line colored by thresholds.                    | Single series |
| `thresholdScheme` | Line colored by percentage thresholds at 40% and 60%. | Single series |
| `stepFill`        | Step line with an opacity fill.                       | Single series |
| `bars`            | Bars with a hue gradient.                             | Single series |
| `barsScheme`      | Bars colored by the green-yellow-red scheme.          | Single series |
| `linesWithPoints` | Lines with small, always visible points.              | Multi-series  |
| `stackedLines`    | Stacked lines with a fill.                            | Multi-series  |
| `stackedPercent`  | Lines stacked to 100%.                                | Multi-series  |
| `stackedBars`     | Stacked bars.                                         | Multi-series  |

### Bar chart

`vizConfigPresets.barchart`. The presets use the `time` field as the x axis, and join multiple series on it.

| Preset                  | Description                                                                  |
| ----------------------- | ---------------------------------------------------------------------------- |
| `paletteClassic`        | Solid bars in the classic palette.                                           |
| `paletteClassicStacked` | Solid stacked bars in the classic palette. Needs more than one number field. |
| `fixedPurpleHue`        | Fixed purple bars with a hue gradient.                                       |
| `viridisHue`            | Bars in the viridis color scheme with a hue gradient.                        |

### Bar gauge

`vizConfigPresets.bargauge`. Each series shows its last non-null value as one bar.

| Preset             | Description                                       |
| ------------------ | ------------------------------------------------- |
| `basic`            | Horizontal bars, value color from thresholds.     |
| `basicVertical`    | Vertical bars, threshold color, text value.       |
| `gradient`         | Horizontal bars, gradient fill from thresholds.   |
| `retroLcd`         | Horizontal, LCD style, green-yellow-red scale.    |
| `gradientBlueRed`  | Horizontal, gradient fill, blue-yellow-red scale. |
| `gradientVertical` | Vertical, gradient fill, no unfilled track.       |

### Gauge

`vizConfigPresets.gauge`. Each series shows as one gauge with a sparkline.

| Preset          | Description                                            |
| --------------- | ------------------------------------------------------ |
| `standard`      | Arc gauge, threshold color.                            |
| `segmented`     | Dashed arc, threshold color.                           |
| `gradient`      | Arc gauge, green-yellow-red gradient fill.             |
| `circle`        | Full circle, threshold color.                          |
| `neon`          | Circle, rounded bar, glow effects, fixed red.          |
| `neonSegmented` | Circle, 10 rounded segments, glow effects, fixed blue. |

The threshold presets use percentage thresholds (yellow from 60%, red from 80%). Percentages are relative to the field's min and max, so [set min and max](#extend-a-preset) when your values have a known range.

### Stat

`vizConfigPresets.stat`. The horizontal presets suit a few series, shown in rows.

| Preset                              | Description                                                   |
| ----------------------------------- | ------------------------------------------------------------- |
| `thresholdValue`                    | Value color from thresholds, no sparkline.                    |
| `thresholdValueSparkline`           | Value color from thresholds, area sparkline.                  |
| `thresholdBackground`               | Background color from thresholds, no sparkline.               |
| `thresholdBackgroundSparkline`      | Background color from thresholds, area sparkline.             |
| `horizontalThresholdValue`          | Horizontal, value color from thresholds, no sparkline.        |
| `horizontalThresholdValueSparkline` | Horizontal, value color from thresholds, area sparkline.      |
| `wideList`                          | Horizontal, name and value, area sparkline, single color.     |
| `list`                              | Compact horizontal list, centered, name and value, sparkline. |

## Extend a preset

`VizConfigBuilder.from(vizConfig)` starts a builder from an existing config, so you can change a preset with the builder's methods and call `build()` for a new `VizConfig`:

```tsx
import { vizConfigPresets, VizConfigBuilder } from '@grafana/query-ui';

const cpuGauge = VizConfigBuilder.from(vizConfigPresets.gauge.neon)
  .setUnit('percent')
  .setMin(0)
  .setMax(100)
  .build();
```

The builder works on a copy, so the preset itself stays unchanged. It keeps the preset's types, so `setOption` and `setCustomFieldConfig` only accept that plugin's options and field config.

| Method                                                                   | Changes                                                           |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| `setUnit`, `setDecimals`, `setMin`, `setMax`, `setNoValue`               | Standard field config. Replaces the preset's value.               |
| `setColor`, `setThresholds`, `setMappings`, `setLinks`, `setDisplayName` | Standard field config. Replaces the preset's value.               |
| `setCustomFieldConfig(key, value)`                                       | The plugin's custom field config. Merges into the preset's value. |
| `setOption(key, value)`                                                  | Panel options. Merges into the preset's value.                    |
| `setOverrides(builder)`                                                  | Field overrides. Adds to the preset's overrides.                  |

A fuller example, with a thicker line, a hidden legend, and an override for one series:

```tsx
const latency = VizConfigBuilder.from(vizConfigPresets.timeseries.stackedLines)
  .setUnit('ms')
  .setCustomFieldConfig('lineWidth', 3)
  .setOption('legend', { showLegend: false })
  .setOverrides((b) =>
    b
      .matchFieldsWithName('errors')
      .overrideColor({ mode: 'fixed', fixedColor: 'red' }),
  )
  .build();
```

`from` accepts any `VizConfig`, so you can also extend a config you built yourself.

Build the config once, outside the component or in a `useMemo`. `VizPanel` resets changes made inside the panel, like legend toggles, whenever it gets a new `vizConfig` object.

## Build a config from scratch

`VizConfigBuilders` has a builder for each panel plugin, seeded with the plugin's default options:

```tsx
import { VizConfigBuilders } from '@grafana/query-ui';
import { LineInterpolation } from '@grafana/schema';

const smoothLines = VizConfigBuilders.timeseries()
  .setCustomFieldConfig('fillOpacity', 30)
  .setCustomFieldConfig('lineInterpolation', LineInterpolation.Smooth)
  .build();
```

It has the same methods as `VizConfigBuilder.from`.

## Render with VizPanel

`VizPanel` renders a visualization inside the standard Grafana panel chrome, with a header, loading indicator and cancel button. It fills its parent, so give the parent a size.

```tsx
import { vizConfigPresets, useDataQuery, VizPanel } from '@grafana/query-ui';

function RequestsPanel() {
  const { data } = useDataQuery({
    queries: [
      {
        refId: 'A',
        datasource: { uid: '<DATASOURCE_UID>' },
        expr: 'sum(rate(http_requests_total[5m]))',
      },
    ],
  });

  return (
    <div style={{ height: 300 }}>
      <VizPanel
        title="Requests for $service"
        description="Request rate per **pod**"
        vizConfig={vizConfigPresets.timeseries.lineFill}
        data={data}
      />
    </div>
  );
}
```

| Prop          | Description                                                                  |
| ------------- | ---------------------------------------------------------------------------- |
| `vizConfig`   | The visualization to render. Required.                                       |
| `data`        | The `PanelData` to show, for example from `useDataQuery`.                    |
| `title`       | Panel title. Variables like `$service` are interpolated.                     |
| `description` | Markdown shown from the info icon in the header. Variables are interpolated. |
| `actions`     | Elements rendered in the panel header, for example buttons.                  |

`VizPanel` loads the panel plugin, applies the plugin's defaults and your field overrides, and wires up the panel's interactions. Zooming changes the time range from `TimeRangeContextProvider`. Legend toggles change the field config until the `vizConfig` prop changes.

## Render with useVizPanel

`useVizPanel` does the same work as `VizPanel` without the chrome. Use it to place a visualization in your own layout, for example a sparkline in a table row. It takes the same props as `VizPanel`, and you render the plugin's panel component yourself:

```tsx
import { getAppEvents } from '@grafana/runtime';
import {
  vizConfigPresets,
  useVizPanel,
  VizConfigBuilder,
} from '@grafana/query-ui';
import type { PanelData } from '@grafana/data';
import { BigValueTextMode } from '@grafana/schema';

const sparkline = VizConfigBuilder.from(
  vizConfigPresets.stat.thresholdValueSparkline,
)
  .setOption('textMode', BigValueTextMode.None)
  .build();

function Sparkline({
  data,
  width,
  height,
}: {
  data?: PanelData;
  width: number;
  height: number;
}) {
  const viz = useVizPanel({ vizConfig: sparkline, data });

  if (!viz.plugin?.panel) {
    return null;
  }

  return (
    <viz.plugin.panel
      id={1}
      title={viz.title}
      data={viz.panelData}
      options={viz.panelOptions}
      fieldConfig={viz.fieldConfig}
      width={width}
      height={height}
      timeZone="browser"
      timeRange={viz.panelData.timeRange}
      transparent
      renderCounter={0}
      replaceVariables={viz.replaceVariables}
      onOptionsChange={viz.onOptionsChange}
      onFieldConfigChange={viz.onFieldConfigChange}
      onChangeTimeRange={viz.onChangeTimeRange}
      eventBus={getAppEvents()}
    />
  );
}
```

The hook returns:

| Field                                    | Description                                                                  |
| ---------------------------------------- | ---------------------------------------------------------------------------- |
| `plugin`                                 | The loaded panel plugin, or `null` while it loads.                           |
| `panelData`                              | `data` with field config and overrides applied to its frames.                |
| `panelOptions`, `fieldConfig`            | The options and field config with the plugin's defaults applied.             |
| `isLoading`                              | `true` while the plugin loads or the query runs.                             |
| `title`, `getDescription`                | The interpolated title, and a function that renders the description as HTML. |
| `onOptionsChange`, `onFieldConfigChange` | Change handlers for the panel. Changes last until `vizConfig` changes.       |
| `onChangeTimeRange`                      | Sets the time range in `TimeRangeContextProvider`, for example on zoom.      |
| `onCancelQuery`                          | Cancels the running `useDataQuery` query.                                    |
| `replaceVariables`                       | Interpolates variables in a string.                                          |

`useVizPanel` doesn't measure anything, so pass the panel an explicit `width` and `height`.
