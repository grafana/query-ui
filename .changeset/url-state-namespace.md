---
'@grafana/query-ui': minor
---

Add `namespace` and `excludeFromNamespace` props to `UrlStateProvider`. With `namespace="gmd"`, every url key below is prefixed (`metric` syncs to `gmd-metric`), so an app embedded in another keeps its keys apart from the host's. `from`, `to` and `timezone` keep their names by default, like the `namespace` option of the Scenes `UrlSyncContextProvider`. The same options are available on `UrlStateRegistry`, and its options type is exported as `UrlStateRegistryOptions`.
