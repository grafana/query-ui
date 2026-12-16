# @grafana/query-ui

## 0.2.0

### Minor Changes

- [#91](https://github.com/grafana/query-ui/pull/91) [`a261fd1`](https://github.com/grafana/query-ui/commit/a261fd1fb20eb9cb9ef73f7b39c3398e97244e9a) Thanks [@torkelo](https://github.com/torkelo)! - Add `useAnnotationQuery` to run an annotation query for the current time range, ported from the `AnnotationsDataLayer` of grafana/scenes. It returns the annotation events as one frame in `data.annotations`. Panels that run the same annotation query share one request.
  
  Add `useApplyAnnotations` to add the results of annotation queries to the data of a panel. It wraps `applyAnnotations` in `useMemo`:
  
  ```tsx
  const data = useDataQuery({ queries });
  const annotations = useAnnotationQuery({ query });
  const panelData = useApplyAnnotations(data.data, annotations.data);
  ```
  
  `applyAnnotations` is exported too, for use outside components.

- [#122](https://github.com/grafana/query-ui/pull/122) [`e4bc705`](https://github.com/grafana/query-ui/commit/e4bc705880512fd330fcb5d14963170ccda4c3ad) Thanks [@torkelo](https://github.com/torkelo)! - Add `onChangeTimeZone` to the time range context. It changes the time zone the range is evaluated in and syncs it to the `timezone` query parameter, so links with `?timezone=utc` open in UTC. A time zone in the URL wins over the `timeZone` prop, and an invalid one is ignored. `TimeRangeContextPicker` now shows the current time zone and applies the one the user picks.

- [#124](https://github.com/grafana/query-ui/pull/124) [`3c25450`](https://github.com/grafana/query-ui/commit/3c25450f3816369f48a8f9bd445a68039f195faa) Thanks [@torkelo](https://github.com/torkelo)! - Add `namespace` and `excludeFromNamespace` props to `UrlStateProvider`. With `namespace="gmd"`, every url key below is prefixed (`metric` syncs to `gmd-metric`), so an app embedded in another keeps its keys apart from the host's. `from`, `to` and `timezone` keep their names by default, like the `namespace` option of the Scenes `UrlSyncContextProvider`. The same options are available on `UrlStateRegistry`, and its options type is exported as `UrlStateRegistryOptions`.

- [#90](https://github.com/grafana/query-ui/pull/90) [`90ecca9`](https://github.com/grafana/query-ui/commit/90ecca9d6e01cfb51dfd6d5b70364edebf144567) Thanks [@torkelo](https://github.com/torkelo)! - Add `vizConfigPresets`, ready-made `VizConfig` objects for the time series, bar chart, bar gauge, gauge and stat visualizations. They match the presets Grafana offers in the panel editor, and you pass one to `VizPanel` as `vizConfig`, for example `vizConfigPresets.gauge.neon`.
  
  Add `VizConfigBuilder.from(vizConfig)` to change an existing config with the builder methods. It copies the config, so the original preset stays unchanged:
  
  ```ts
  const cpuGauge = VizConfigBuilder.from(vizConfigPresets.gauge.neon)
    .setUnit('percent')
    .setMin(0)
    .setMax(100)
    .build();
  ```
  
  Export `useVizPanel` and its `VizPanelProps` type, to render a visualization without the panel chrome.

### Patch Changes

- [#120](https://github.com/grafana/query-ui/pull/120) [`1145fb9`](https://github.com/grafana/query-ui/commit/1145fb9bbd0e5f01b14b1f28e6dab32b274391ac) Thanks [@torkelo](https://github.com/torkelo)! - `TimeRangeRefresh` no longer auto refreshes while the browser tab is hidden. When the tab is shown again after a skipped refresh, it refreshes once. Auto refresh is also off in the Grafana image renderer.

## 0.1.0

### Minor Changes

- [#77](https://github.com/grafana/query-ui/pull/77) [`fd522ba`](https://github.com/grafana/query-ui/commit/fd522ba2eee9a7363945d0f91984398a330372f0) Thanks [@torkelo](https://github.com/torkelo)! - Initial release of `@grafana/query-ui`, a library for building Grafana data exploration applications.
