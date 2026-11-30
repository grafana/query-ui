---
'@grafana/query-ui': minor
---

Add `useAnnotationQuery` to run an annotation query for the current time range, ported from the `AnnotationsDataLayer` of grafana/scenes. It returns the annotation events as one frame in `data.annotations`. Panels that run the same annotation query share one request.

Add `applyAnnotations` to add the results of annotation queries to the data of a panel:

```tsx
const data = useDataQuery({ queries });
const annotations = useAnnotationQuery({ query });
const panelData = useMemo(
  () => applyAnnotations(data.data, annotations.data),
  [data.data, annotations.data],
);
```
