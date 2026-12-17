---
'@grafana/query-ui': minor
---

A `TimeRangeContextProvider` nested inside another one no longer depends on the outer one's settings:

- It evaluates its range in the outer provider's time zone unless its own URL key or `timeZone` prop sets one. Before, it used the user's time zone.
- It caches nothing without a `cacheKey` of its own. Before, it shared the outer provider's default `root` key, so it started on the outer range and ignored its own `initFrom` and `initTo`.

The time range state gets a `parent` field with the state of the provider above, which has its own `parent` in turn. A component inside a nested provider reads and sets the range around it through `useTimeRange().parent`.
