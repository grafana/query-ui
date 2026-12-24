# @grafana/query-ui

## 0.3.0

### Minor Changes

- [#125](https://github.com/grafana/query-ui/pull/125) [`64b941e`](https://github.com/grafana/query-ui/commit/64b941ec238bd73e176f67d5ee1468a09f426f67) Thanks [@torkelo](https://github.com/torkelo)! - Add `applyMode` to `AdhocFiltersProvider`, like `applyMode` on a Scenes ad hoc filters variable. With the default, `'auto'`, `useDataQuery` sends the filters with every query, as before. With `'manual'`, it sends none, so queries that put the filters in themselves with `${filters}` don't get them twice.

- [#126](https://github.com/grafana/query-ui/pull/126) [`ca54c98`](https://github.com/grafana/query-ui/commit/ca54c98f0be58f0878743a74712f7ddd3ae9abfb) Thanks [@torkelo](https://github.com/torkelo)! - Add `getTagKeys` and `getTagValues` props to `AdhocFiltersProvider`. When set, the filter editor calls them instead of the data source's methods, for example to cut a long key list short:
  
  ```tsx
  <AdhocFiltersProvider
    datasource={{ uid: '${ds}' }}
    getTagKeys={async ({ datasource, options }) =>
      (await datasource.getTagKeys!(options)).slice(0, 10000)
    }
  >
  ```
  
  They get the data source and the options the editor would pass to it, and may return `MetricFindValue[]` or `GetTagResponse`. The input and result types are exported as `TagKeysProviderInput`, `TagValuesProviderInput` and `TagProviderResult`.

- [#115](https://github.com/grafana/query-ui/pull/115) [`005110b`](https://github.com/grafana/query-ui/commit/005110baefad6771a3f84136af6578395fc4ca2c) Thanks [@torkelo](https://github.com/torkelo)! - Add `CursorSyncProvider`, which shares the cursor (crosshair or tooltip) between the `VizPanel`s below it. Panels below another provider, or below none, don't share it. To group panels that don't share a parent, give their providers the same `scope`:
  
  ```tsx
  <CursorSyncProvider sync={DashboardCursorSync.Tooltip}>
    <VizPanel title="Requests" vizConfig={vizConfig} data={requests} />
    <VizPanel title="Errors" vizConfig={vizConfig} data={errors} />
  </CursorSyncProvider>
  
  <CursorSyncProvider scope="cpu">
    <VizPanel title="CPU" vizConfig={vizConfig} data={cpu} />
  </CursorSyncProvider>
  ```

- [#134](https://github.com/grafana/query-ui/pull/134) [`72c4f3d`](https://github.com/grafana/query-ui/commit/72c4f3d1ff7479160ee6d6eaa4d3269b819a1f4f) Thanks [@torkelo](https://github.com/torkelo)! - Add sizing props to `GridPanelLayout`, so you describe a grid without CSS grid strings:
  
  - `columns` sets a fixed number of equal columns.
  - `minColumnWidth` fits as many columns as the width allows (default 400).
  - `rowHeight` sets the row height in pixels (default 320).
  - `gap` sets the row and column gap.
  
  `GridPanelLayoutItem` takes `colSpan` and `rowSpan`.
  
  ```tsx
  <GridPanelLayout columns={3} rowHeight={240} gap={2}>
    <GridPanelLayoutItem colSpan={2}>
      <VizPanel … />
    </GridPanelLayoutItem>
    <VizPanel … />
  </GridPanelLayout>
  ```
  
  Add `fillHeight`, which grows the rows to share the parent's height, so panels fit the screen or a container. Rows never shrink below `rowHeight`. When they don't fit, the grid scrolls. The parent needs a definite height; without one, the rows stay at `rowHeight`.
  
  Below the `md` breakpoint, a grid sized with these props becomes a single column, and items drop their column spans. The `md` prop takes the new props too, for example `md={{ columns: 2 }}` or `md={{ fillHeight: false }}`.
  
  The CSS props (`templateColumns`, `autoRows`, `rowGap`, `columnGap`) still work and override the new props. Grids that use them keep their columns below `md`. A default grid's columns now shrink to fit containers narrower than 400px, instead of overflowing.
  
  `LazyLoader` now applies `rootMargin` inside scrolling ancestors too, in browsers that support `IntersectionObserver` `scrollMargin`.

- [#127](https://github.com/grafana/query-ui/pull/127) [`3a15b78`](https://github.com/grafana/query-ui/commit/3a15b7879fbfe4502bd1278154d5a0b138027d76) Thanks [@torkelo](https://github.com/torkelo)! - A `TimeRangeContextProvider` nested inside another one no longer depends on the outer one's settings:
  
  - It evaluates its range in the outer provider's time zone unless its own URL key or `timeZone` prop sets one. Before, it used the user's time zone.
  - It caches nothing without a `cacheKey` of its own. Before, it shared the outer provider's default `root` key, so it started on the outer range and ignored its own `initFrom` and `initTo`.
  
  The time range state gets a `parent` field with the state of the provider above, which has its own `parent` in turn. A component inside a nested provider reads and sets the range around it through `useTimeRange().parent`.

- [#121](https://github.com/grafana/query-ui/pull/121) [`c196372`](https://github.com/grafana/query-ui/commit/c196372f5a2b8966d18ab49db66bc278beece893) Thanks [@torkelo](https://github.com/torkelo)! - `TimeRangeRefresh` now syncs its auto-refresh interval to the `refresh` url key, so a shared link with `refresh=1m` refreshes every minute and a reload keeps the interval. Turning auto refresh off removes the key.
  
  The picker offers the Scenes default intervals, minus those below the instance's `min_refresh_interval`. Pass `intervals` or `minRefreshInterval` to override them. A url interval that isn't offered rounds down to the closest one that is:
  
  ```tsx
  <TimeRangeRefresh intervals={['30s', '1m', '5m']} />
  // ?refresh=2m → the picker shows 1m and refreshes every minute
  ```
  
  Export the `TimeRangeRefreshProps` type.

- [#127](https://github.com/grafana/query-ui/pull/127) [`3a15b78`](https://github.com/grafana/query-ui/commit/3a15b7879fbfe4502bd1278154d5a0b138027d76) Thanks [@torkelo](https://github.com/torkelo)! - Add `TimeNavigatorPanel`, a graph that works as a time range picker for the view around it. Drag across the graph to select a time range, which shows as a region annotation you can move and resize. Each change sets the time range around the navigator.
  
  Render the navigator inside a `TimeRangeContextProvider` of its own, nested in the one it selects for, and pass it the `data` to show. The inner provider holds the navigator's own time range, so hooks such as `useDataQuery` and `useAnnotationQuery` below it query that range.
  
  ```tsx
  <TimeRangeContextProvider>
    <TimeRangeContextProvider initFrom="now-7d" cacheKey="requests-navigator">
      <RequestsNavigator />
    </TimeRangeContextProvider>
    {/* Panels here use the range selected in the navigator */}
  </TimeRangeContextProvider>;
  
  function RequestsNavigator() {
    const { data } = useDataQuery({ queries: [query] });
    const deploys = useAnnotationQuery({ query: deploysQuery });
    const panelData = useApplyAnnotations(data, deploys.data);
  
    return <TimeNavigatorPanel title="Requests" data={panelData} />;
  }
  ```
  
  The selection defaults to `light-blue`. Set `selectionColor="text"` on `TimeNavigatorPanel` to use the theme's text color for the selection fill, edges, and handles.
  
  The navigator draws in the same panel chrome as `VizPanel`. Small icon buttons in its header move and zoom its own range, and a calendar button opens Grafana's time range selector to set it. The graph pans the range from the x axis, and a double-click zooms it out. A range that ends at now stays relative to now as you zoom it. The calendar button needs Grafana 13.4 or later, the first version that shares `TimeRangeSelector` with plugins; older versions show the header without it. With a `UrlStateProvider` above, the navigator's range syncs to the next free url keys, such as `from2` and `to2`.
  
  `TimeNavigatorToggleButton` is a toolbar button that shows or hides the navigator, sized to sit beside `TimeRangeContextPicker`. You keep the state and pass it in:
  
  ```tsx
  const [isOpen, setIsOpen] = useState(true);
  
  <TimeRangeContextPicker />
  <TimeNavigatorToggleButton isOpen={isOpen} onToggle={setIsOpen} />
  {isOpen && (
    <TimeRangeContextProvider initFrom="now-7d" cacheKey="requests-navigator">
      <RequestsNavigator />
    </TimeRangeContextProvider>
  )}
  ```
  
  Also export `defaultTimeNavigatorVizConfig`, the navigator graph's default look, to adapt with `VizConfigBuilder.from`.

- [#123](https://github.com/grafana/query-ui/pull/123) [`526603c`](https://github.com/grafana/query-ui/commit/526603c57b4588c530e9ae941b1b28b8d7ad379c) Thanks [@torkelo](https://github.com/torkelo)! - `TimeRangeContextPicker` now zooms out and moves the range back and forward. Zoom out doubles the span around its center (a zero span becomes 30 seconds). Move shifts the range by half its span. Each writes an absolute range to the URL. The move buttons show "Move 30m backward" and "Move 30m forward" tooltips, and the forward tooltip is hidden when the move would pass now.

- [#162](https://github.com/grafana/query-ui/pull/162) [`69b843b`](https://github.com/grafana/query-ui/commit/69b843b8be16189bf184275ec918b9c097a56169) Thanks [@torkelo](https://github.com/torkelo)! - `UrlStateProvider` no longer gives consumers numbered url keys, and a namespace now prefixes every key.
  
  - Two consumers that sync the same key now share it. Before, the second one got a numbered key, like `from2`. To keep a nested consumer apart, wrap it in a nested `<UrlStateProvider namespace="inner">`: it syncs through the provider above and prefixes every key below, so a nested `TimeRangeContextProvider` syncs to `inner-from` and `inner-to`. Namespaces of nested providers stack, outermost first.
  - A `namespace` now prefixes `from`, `to` and `timezone` too. Before, they kept their names by default.
  - The `registry` and `excludeFromNamespace` props of `UrlStateProvider` are gone, and so are the `UrlStateRegistry` and `UrlStateRegistryOptions` exports. `UrlState` has a `urlKey` method in place of `registry`.

### Patch Changes

- [#127](https://github.com/grafana/query-ui/pull/127) [`3a15b78`](https://github.com/grafana/query-ui/commit/3a15b7879fbfe4502bd1278154d5a0b138027d76) Thanks [@torkelo](https://github.com/torkelo)! - Raise the `@grafana/data`, `@grafana/runtime`, `@grafana/schema` and `@grafana/ui` dependencies to `^13.4.0`.

- [#131](https://github.com/grafana/query-ui/pull/131) [`9d25a70`](https://github.com/grafana/query-ui/commit/9d25a70c831e15e139e048534d8257e25b9a07cc) Thanks [@torkelo](https://github.com/torkelo)! - Fix `VizPanel` and `useVizPanel` building a new visualization over and over. The panel data now carries a `structureRev`, so time series panels keep their plot when new frames have the same fields and field config, and only draw the new values. They used to build a new plot for every new set of frames, which came with every query result and every URL change, such as a refresh, a time range change or a variable change.

- [#135](https://github.com/grafana/query-ui/pull/135) [`0aaa7e0`](https://github.com/grafana/query-ui/commit/0aaa7e0a7e3c8b021768ccaf25379fea079a70ce) Thanks [@hugohaggmark](https://github.com/hugohaggmark)! - `VizPanel` now shows query errors in the panel header tooltip.

- [#140](https://github.com/grafana/query-ui/pull/140) [`49ee5ff`](https://github.com/grafana/query-ui/commit/49ee5ffc1e3863ed7f518a8d1e8e30ab62fd2c60) Thanks [@hugohaggmark](https://github.com/hugohaggmark)! - Use the time range’s time zone for panel axes, tooltips and field formatting.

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
