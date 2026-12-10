---
'@grafana/query-ui': minor
---

Add `applyMode` to `AdhocFiltersProvider`, like `applyMode` on a Scenes ad hoc filters variable. With the default, `'auto'`, `useDataQuery` sends the filters with every query, as before. With `'manual'`, it sends none, so queries that put the filters in themselves with `${filters}` don't get them twice.
