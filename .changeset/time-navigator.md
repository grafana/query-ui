---
'@grafana/query-ui': minor
---

Add `TimeNavigatorPanel`, a graph that works as a time range picker for the view around it. Drag across the graph to select a time range, which shows as a region annotation you can move and resize. Each change sets the time range around the navigator.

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
