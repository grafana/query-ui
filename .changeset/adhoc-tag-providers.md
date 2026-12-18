---
'@grafana/query-ui': minor
---

Add `getTagKeys` and `getTagValues` props to `AdhocFiltersProvider`. When set, the filter editor calls them instead of the data source's methods, for example to cut a long key list short:

```tsx
<AdhocFiltersProvider
  datasource={{ uid: '${ds}' }}
  getTagKeys={async ({ datasource, options }) =>
    (await datasource.getTagKeys!(options)).slice(0, 10000)
  }
>
```

They get the data source and the options the editor would pass to it, and may return `MetricFindValue[]` or `GetTagResponse`. The input and result types are exported as `TagKeysProviderInput`, `TagValuesProviderInput` and `TagProviderResult`.
