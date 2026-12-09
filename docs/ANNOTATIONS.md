# Annotations

This page covers how to run annotation queries with `@grafana/query-ui` and show their results on panels. It assumes the providers from [OVERVIEW.md](OVERVIEW.md) are mounted: `QueryClientProvider` and `TimeRangeContextProvider`.

Two exports do the work:

| Export                | Use it to                                                                       |
| --------------------- | ------------------------------------------------------------------------------- |
| `useAnnotationQuery`  | Run an annotation query for the current time range and get its events.          |
| `useApplyAnnotations` | Add the events from one or more annotation queries to the data a panel renders. |
| `applyAnnotations`    | The same, as a plain function for use outside components.                       |

For a working example, refer to the annotations demo in `apps/demo-app/src/components/AnnotationsDemo.tsx`. The demo app serves it at `/a/query-ui-demo-app/annotations-demo`.

## Show annotations on a panel

Run the data query and the annotation query side by side, then merge them with `useApplyAnnotations` before passing the data to `VizPanel`:

```tsx
import type { AnnotationQuery } from '@grafana/data';
import {
  useAnnotationQuery,
  useApplyAnnotations,
  useDataQuery,
  VizPanel,
} from '@grafana/query-ui';

const deploys: AnnotationQuery = {
  name: 'Deploys',
  enable: true,
  iconColor: 'purple',
  datasource: { uid: 'gdev-testdata' },
  target: { refId: 'Anno', scenarioId: 'annotations', lines: 5 },
};

function RequestsPanel() {
  const { data } = useDataQuery({
    queries: [{ refId: 'A', datasource: { uid: 'gdev-testdata' } }],
  });
  const annotations = useAnnotationQuery({ query: deploys });

  const panelData = useApplyAnnotations(data, annotations.data);

  return (
    <VizPanel title="Requests" vizConfig={timeseriesConfig} data={panelData} />
  );
}
```

`useApplyAnnotations` wraps `applyAnnotations` in `useMemo`. It returns the same object until `data` or an annotation result changes. A new object on every render would make the panel process its data again on every render.

Outside components, call `applyAnnotations(data, ...results)` directly. It returns a new object whenever it adds annotations, so memoize it yourself if you use it in a render path.

Panels that draw annotations, such as time series, read them from `data.annotations` and draw a marker for each event.

## Write the annotation query

`useAnnotationQuery` takes an `AnnotationQuery` from `@grafana/data`. That's the same model a dashboard stores for each annotation, so you can copy one from a dashboard's JSON model.

| Field        | Purpose                                                                                   |
| ------------ | ----------------------------------------------------------------------------------------- |
| `name`       | The annotation's name. Each event gets it as its `type`.                                  |
| `enable`     | Whether the query runs, when the hook gets no `enabled` option.                           |
| `iconColor`  | The color of the markers, as a Grafana color name like `red` or a hex value.              |
| `datasource` | The data source to query. A `{ uid }` ref is enough.                                      |
| `target`     | The query itself, in the data source's own query model.                                   |
| `mappings`   | Optional. Which frame fields become the event's `time`, `text`, `tags`, and other fields. |

The hook doesn't interpolate variables in the query, just like `useDataQuery`. Run every string that references a variable through `useInterpolator`, and hold the query back with `enabled` until the variable is ready:

```tsx
const [uid, loading] = useInterpolator('${ds}');
const query = useMemo(() => ({ ...deploys, datasource: { uid } }), [uid]);
const annotations = useAnnotationQuery({ query, enabled: !loading });
```

### Hook options

| Option      | Default                            | Description                                                           |
| ----------- | ---------------------------------- | --------------------------------------------------------------------- |
| `query`     | required                           | The annotation query.                                                 |
| `enabled`   | `query.enable`, or `true` if unset | Turns the query off. A disabled query returns no data.                |
| `staleTime` | `30000`                            | How long, in milliseconds, a result counts as fresh before a refetch. |

## Share annotations between panels

To show the same annotations on several panels, call `useAnnotationQuery` with the same query in each panel. Hooks that run the same query share one request and one cached result, so you don't need to run the query in a parent and pass the result down.

This is how page-wide annotations work, the ones Scenes attaches to the whole scene. Keep the query in a constant, or build it from the same inputs in each panel, so every panel produces the same query.

## Combine several annotation queries

`useApplyAnnotations` takes any number of annotation results after the data. It adds their events after the annotations the data has already, and skips results that are `undefined`:

```tsx
const global = useAnnotationQuery({ query: deploys });
const local = useAnnotationQuery({ query: incidents });

const panelData = useApplyAnnotations(data, global.data, local.data);
```

When no result has annotations to add, `useApplyAnnotations` returns `data` itself.

## Toggle annotations on and off

Pass `enabled: false` to hide a query's annotations. A disabled query returns `undefined` as its `data`, so `useApplyAnnotations` skips it and its markers leave the panel. Turning it back on shows the cached result, if there is one, and refetches it when it's stale.

```tsx
const [showDeploys, setShowDeploys] = useState(true);
const annotations = useAnnotationQuery({
  query: deploys,
  enabled: showDeploys,
});

<InlineSwitch
  label="Deploys"
  showLabel
  value={showDeploys}
  onChange={(e) => setShowDeploys(e.currentTarget.checked)}
/>;
```

## Apply annotations after transformations

When a panel transforms its data, apply the annotations to the output of `useDataTransformer`:

```tsx
const { data } = useDataQuery({ queries });
const transformed = useDataTransformer(transformations, data);
const annotations = useAnnotationQuery({ query: deploys });

const panelData = useApplyAnnotations(transformed, annotations.data);
```

The transformer runs again whenever the annotations of its input change. Applying the annotations first would run every transformation again each time an annotation query returns.

## What the hook returns

`useAnnotationQuery` returns a TanStack Query `UseQueryResult<PanelData>`, like `useDataQuery`. In `data`:

- `annotations` holds one data frame with a row per event. Its `meta.dataTopic` is `DataTopic.Annotations`.
- `series` is empty.
- `state` is `LoadingState.Loading` while a query runs, `Done` when it's finished, and `Error` when it failed.
- `errors` holds the error message when the query failed. A failed annotation query doesn't reject, so `isError` stays `false`.

Each event row has the fields the data source returned, such as `time`, `timeEnd`, `title`, `text`, and `tags`. The hook adds:

| Field      | Value                                                                                       |
| ---------- | ------------------------------------------------------------------------------------------- |
| `color`    | The `iconColor` of the query. Alert state changes get the color of their new state instead. |
| `type`     | The `name` of the query.                                                                    |
| `isRegion` | `true` when the event has a `timeEnd` that differs from its `time`.                         |
| `source`   | The annotation query that produced the event.                                               |

Events with the same `id` are deduplicated, so a data source that returns an event twice draws one marker.

The query runs again when the query, the time range, the time zone, or the ad hoc filters from `AdhocFiltersContext` change. A refresh re-runs it when the time range is relative, since the refresh evaluates the range again. Until a new result arrives, the hook keeps returning the previous one in the loading state, so markers stay on the panel while the time range changes.

To refetch every annotation query yourself, use the first element of their query keys:

```ts
queryClient.invalidateQueries({ queryKey: [annotationQueryKey] });
```

## Data source support

The hook runs the query the same way Grafana dashboards do, so any data source that supports annotations in a dashboard works:

- **Data sources with annotation support** go through `runRequest`. The data source's own `annotations` support prepares the query and turns the frames into events. For any step it doesn't define, the hook falls back to Grafana's standard support. That support maps each frame field to the event field of the same name, and otherwise uses the first time field as `time` and the first string field as `text`.
- **Prometheus, Loki, Elasticsearch, and OpenSearch** go through their legacy `annotationQuery` method, because their annotation editors still build queries for it. So does any data source with `annotationQuery` but no annotation support.

## Migrate from Scenes

Scenes runs annotation queries in `AnnotationsDataLayer` objects, attached to a scene, a panel, or a query runner through `$data`. In query-ui, each panel calls the hook for the annotations it shows.

| Scenes                                                       | query-ui                                                         |
| ------------------------------------------------------------ | ---------------------------------------------------------------- |
| `new dataLayers.AnnotationsDataLayer({ query })`             | `useAnnotationQuery({ query })`                                  |
| `SceneDataLayerSet` on the scene, for every panel            | The same `useAnnotationQuery` call in each panel                 |
| A layer set on the `SceneQueryRunner` or the panel's `$data` | `useApplyAnnotations(data, global.data, local.data)`             |
| The layer's `isEnabled` state                                | The hook's `enabled` option                                      |
| `SceneDataLayerControls`                                     | Your own switch, for example `InlineSwitch`, that sets `enabled` |

Two Scenes features have no counterpart yet:

- Filtering annotations by panel id (`dataLayerFilter`), which dashboards use for annotations added to one panel.
- The `__sceneObject` scoped variable that Scenes passes to data sources with the request.

For the rest of a Scenes app, refer to [SCENES_MIGRATION.md](SCENES_MIGRATION.md).
