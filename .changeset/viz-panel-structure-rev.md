---
'@grafana/query-ui': patch
---

Fix `VizPanel` and `useVizPanel` building a new visualization over and over. The panel data now carries a `structureRev`, so time series panels keep their plot when new frames have the same fields and field config, and only draw the new values. They used to build a new plot for every new set of frames, which came with every query result and every URL change, such as a refresh, a time range change or a variable change.
