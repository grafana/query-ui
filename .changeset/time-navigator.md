---
'@grafana/query-ui': minor
---

Add `TimeNavigator`, a graph that works as a time range picker for the view around it. Drag across the graph to select a time range, which shows as a region annotation you can move and resize. Each change sets the time range of the closest `TimeRangeContextProvider` above the navigator.

The navigator has a time range of its own, which its graph and its `queries` use. Its toolbar moves, zooms and sets that range, the graph pans it from the x axis, and a double-click zooms it out. A range that ends at now stays relative to now as you zoom it. With a `UrlStateProvider` above, the navigator's range syncs to the next free url keys, such as `from2` and `to2`.

```tsx
<TimeRangeContextProvider>
  <TimeNavigator queries={[query]} initFrom="now-7d" initTo="now" />
  {/* Panels here use the range selected in the navigator */}
</TimeRangeContextProvider>
```

Also export `defaultTimeNavigatorVizConfig`, the navigator graph's default look, to adapt with `VizConfigBuilder.from`.
