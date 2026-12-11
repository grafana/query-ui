---
'@grafana/query-ui': patch
---

`VizPanel` and `useVizPanel` now set `structureRev` on the panel data. Time series panels keep their plot when new data comes in with the same fields and field config, and only draw the new values. They used to build a new plot for every query result, for example on each refresh or time range change.
