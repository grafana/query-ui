---
'@grafana/query-ui': patch
---

Fix `VizPanel` and `useVizPanel` rebuilding the visualization on every URL change. A change to the time range, a variable or any other query parameter used to give every panel new frames, so time series panels threw away their plot and drew a new one. A panel now keeps its frames until its data, its field config or what that config interpolates to changes. A field config that uses `${__url}`, `$__from` or a variable still updates when those change.
