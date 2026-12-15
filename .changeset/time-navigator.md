---
'@grafana/query-ui': minor
---

Add `TimeNavigator`, a graph that works as a time range picker for the view around it. Drag across the graph to select a time range, which shows as a region annotation you can move and resize. Each change sets the time range of the closest `TimeRangeContextProvider` above the navigator.

The navigator has a time range of its own, which its graph and its `queries` use. It draws in the same panel chrome as `VizPanel`. Small icon buttons in its header move and zoom that range, and a calendar button opens Grafana's time range selector to set it. The graph pans the range from the x axis, and a double-click zooms it out. A range that ends at now stays relative to now as you zoom it. The calendar button needs Grafana 13.4 or later, the first version that shares `TimeRangeSelector` with plugins; older versions show the header without it. With a `UrlStateProvider` above, the navigator's range syncs to the next free url keys, such as `from2` and `to2`.

```tsx
<TimeRangeContextProvider>
  <TimeNavigator queries={[query]} initFrom="now-7d" initTo="now" />
  {/* Panels here use the range selected in the navigator */}
</TimeRangeContextProvider>
```

To query the data yourself, for example to add annotations with `useAnnotationQuery`, render `TimeNavigatorPanel` with `data` inside a `TimeRangeContextProvider` of its own. Hooks below that provider query the navigator's range, and the selection sets the range around it. `TimeNavigator` is the shortcut that does this for a list of queries.

```tsx
<TimeRangeContextProvider initFrom="now-7d" cacheKey="requests-navigator">
  <RequestsNavigator />
</TimeRangeContextProvider>;

function RequestsNavigator() {
  const { data } = useDataQuery({ queries: [query] });
  return <TimeNavigatorPanel title="Requests" data={data} />;
}
```

`TimeNavigatorToggleButton` is a toolbar button that shows or hides the navigator, sized to sit beside `TimeRangeContextPicker`. You keep the state and pass it in:

```tsx
const [isOpen, setIsOpen] = useState(true);

<TimeRangeContextPicker />
<TimeNavigatorToggleButton isOpen={isOpen} onToggle={setIsOpen} />
{isOpen && <TimeNavigator queries={[query]} />}
```

Also export `defaultTimeNavigatorVizConfig`, the navigator graph's default look, to adapt with `VizConfigBuilder.from`.
