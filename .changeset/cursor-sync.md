---
'@grafana/query-ui': minor
---

Add `CursorSyncProvider`, which shares the cursor (crosshair or tooltip) between the `VizPanel`s below it. Panels below another provider, or below none, don't share it. To group panels that don't share a parent, give their providers the same `scope`:

```tsx
<CursorSyncProvider sync={DashboardCursorSync.Tooltip}>
  <VizPanel title="Requests" vizConfig={vizConfig} data={requests} />
  <VizPanel title="Errors" vizConfig={vizConfig} data={errors} />
</CursorSyncProvider>

<CursorSyncProvider scope="cpu">
  <VizPanel title="CPU" vizConfig={vizConfig} data={cpu} />
</CursorSyncProvider>
```
