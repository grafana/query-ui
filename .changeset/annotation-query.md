---
'@grafana/query-ui': minor
---

Add `useAnnotationQuery` to run an annotation query for the current time range, ported from the `AnnotationsDataLayer` of grafana/scenes. It returns the annotation events as one frame in `data.annotations`. Panels that run the same annotation query share one request.

Add `useApplyAnnotations` to add the results of annotation queries to the data of a panel. It wraps `applyAnnotations` in `useMemo`:

```tsx
const data = useDataQuery({ queries });
const annotations = useAnnotationQuery({ query });
const panelData = useApplyAnnotations(data.data, annotations.data);
```

`applyAnnotations` is exported too, for use outside components.
