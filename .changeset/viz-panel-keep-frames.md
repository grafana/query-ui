---
'@grafana/query-ui': patch
---

`VizPanel` and `useVizPanel` no longer give a panel new frames on every URL change. A change to the time range, a variable or any other query parameter used to make every panel apply its field config again and draw itself again. A panel now keeps its frames until its data, its field config or what that config interpolates to changes. A field config that uses `${__url}`, `$__from` or a variable still updates when those change.
