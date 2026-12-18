---
'@grafana/query-ui': minor
---

`UrlStateProvider` no longer gives consumers numbered url keys, and a namespace now prefixes every key.

- Two consumers that sync the same key now share it. Before, the second one got a numbered key, like `from2`. To keep a nested consumer apart, wrap it in a nested `<UrlStateProvider namespace="inner">`: it syncs through the provider above and prefixes every key below, so a nested `TimeRangeContextProvider` syncs to `inner-from` and `inner-to`. Namespaces of nested providers stack, outermost first.
- A `namespace` now prefixes `from`, `to` and `timezone` too. Before, they kept their names by default.
- The `registry` and `excludeFromNamespace` props of `UrlStateProvider` are gone, and so are the `UrlStateRegistry` and `UrlStateRegistryOptions` exports. `UrlState` has a `urlKey` method in place of `registry`.
