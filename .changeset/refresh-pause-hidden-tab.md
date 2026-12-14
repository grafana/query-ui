---
'@grafana/query-ui': patch
---

`TimeRangeRefresh` no longer auto refreshes while the browser tab is hidden. When the tab is shown again after a skipped refresh, it refreshes once. Auto refresh is also off in the Grafana image renderer.
