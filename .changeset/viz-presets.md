---
'@grafana/query-ui': minor
---

Add `vizConfigPresets`, ready-made `VizConfig` objects for the time series, bar chart, bar gauge, gauge and stat visualizations. They match the presets Grafana offers in the panel editor, and you pass one to `VizPanel` as `vizConfig`, for example `vizConfigPresets.gauge.neon`.

Add `VizConfigBuilder.from(vizConfig)` to change an existing config with the builder methods. It copies the config, so the original preset stays unchanged:

```ts
const cpuGauge = VizConfigBuilder.from(vizConfigPresets.gauge.neon)
  .setUnit('percent')
  .setMin(0)
  .setMax(100)
  .build();
```

Export `useVizPanel` and its `VizPanelProps` type, to render a visualization without the panel chrome.
