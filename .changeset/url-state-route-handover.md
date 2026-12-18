---
'@grafana/query-ui': patch
---

Fix `useUrlState` reading a numbered url key after a route change. The page under the new route rendered while the old page still held its keys, so it claimed `refresh2` instead of `refresh` and dropped the value the link carried. A consumer that hasn't mounted yet now takes over the keys the page it replaces releases.
