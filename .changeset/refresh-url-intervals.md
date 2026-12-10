---
'@grafana/query-ui': minor
---

`TimeRangeRefresh` now syncs its auto-refresh interval to the `refresh` url key, so a shared link with `refresh=1m` refreshes every minute and a reload keeps the interval. Turning auto refresh off removes the key.

The picker offers the Scenes default intervals, minus those below the instance's `min_refresh_interval`. Pass `intervals` or `minRefreshInterval` to override them. A url interval that isn't offered rounds down to the closest one that is:

```tsx
<TimeRangeRefresh intervals={['30s', '1m', '5m']} />
// ?refresh=2m → the picker shows 1m and refreshes every minute
```

Export the `TimeRangeRefreshProps` type.
