---
'@grafana/query-ui-scripthost': minor
---

Rename the script components `Grid` and `GridItem` to `GridPanelLayout` and `GridPanelLayoutItem`, matching `@grafana/query-ui`. They take the library's props and defaults: `columns`, `minColumnWidth` (400), `rowHeight` (320), `gap` and `fillHeight`, and `colSpan` and `rowSpan` on items. Scripts that import `Grid` or `GridItem` must switch to the new names; the default column width and row height also change from 360 and 300 to 400 and 320.
