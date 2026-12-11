---
'@grafana/query-ui': patch
---

`useDataQuery` now sends a 16-character request id, a hash of the query, instead of the query's full JSON. Grafana appends the request id to the `/api/ds/query` URL. Large queries, such as testdata raw frames or long SQL, made that URL 100 KB or longer, and proxies with the usual 8 KB limit answer that with 414. Canceling a query from `VizPanel` still works.
