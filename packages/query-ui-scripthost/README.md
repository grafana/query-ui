# @grafana/query-ui-scripthost

Run dashboard scripts, for example ones written by AI agents, safely in the main Grafana page. A script is TSX that runs in a QuickJS WebAssembly sandbox and returns a description of the UI. The host renders that description with `@grafana/query-ui` and `@grafana/ui` components.

> **Status:** prototype. The script API and the component allowlist will change.

## Installation

```bash
pnpm add @grafana/query-ui-scripthost @grafana/query-ui
```

`@grafana/query-ui` is a peer dependency: the script host uses its time range and data query hooks, so it must share your app's copy.

## Usage

Render `ScriptedDashboard` inside the query-ui providers your app already uses (`QueryClientProvider`, `TimeRangeContextProvider`):

```tsx
import { ScriptedDashboard } from '@grafana/query-ui-scripthost';

const source = `
import { Panel, Button, useState } from '@grafana/dashboard';

export default function Dashboard() {
  const [detail, setDetail] = useState(false);
  return (
    <>
      <Panel viz="stat" title="CPU" height={160} query={{ expr: 'avg(rate(cpu[5m]))' }}
             actions={<Button icon="search-plus" tooltip="Details" onClick={() => setDetail(!detail)} />} />
      {detail && <Panel viz="timeseries" title="CPU by host" height={300} query={{ expr: 'rate(cpu[5m])' }} />}
    </>
  );
}
`;

export function MyPage() {
  return (
    <ScriptedDashboard source={source} defaultDatasourceUid="my-prometheus" />
  );
}
```

## Script API

Scripts import from `@grafana/dashboard`; the same names are also globals. No other module can be imported.

| Export                                 | What it does                                                                                             |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `Grid`, `GridItem`                     | Panel grid (`columns`, `minColumnWidth`, `rowHeight`, `gap`; items take `colSpan`, `rowSpan`)            |
| `Stack`, `Box`                         | Layout (`direction`, `gap`, `alignItems`, `justifyContent`, `wrap`; `padding`, `border`, `background`)   |
| `Text`, `Badge`                        | Text and status labels                                                                                   |
| `Button`, `RadioButtonGroup`, `Switch` | Controls. Handlers get plain values: nothing for `onClick`, the value for `onChange`.                    |
| `Panel`                                | A query-ui `VizPanel` with `viz`, `title`, `query`, `unit`, `thresholds`, `options`, `actions`, and more |
| `useState(initial)`                    | Component state, as in React                                                                             |
| `useQuery(query)`                      | Reduced results for a query: `{ state, series: [{ name, labels, last, mean, min, max }] }`               |
| `useTimeRange()`                       | The current time range as `{ from, to }` strings                                                         |

The full list of components and their props is in `src/sandbox/api.ts` and `src/renderer/ScriptNodes.tsx`.

## Security model

- **No host access.** The QuickJS VM has no DOM, network, storage, timers or host objects. Data crosses the boundary only as JSON strings.
- **Allowlisted rendering.** The host renders only known components and reads only expected props: enums, clamped numbers, CSS color names and hex values, and allowlisted panel options. Strings render as text. Any other element renders as an error box.
- **Limits.** Each sandbox gets 32MB of memory and a time budget per call: 250ms to load, 100ms per render, 50ms per handler. Trees are capped at 5000 nodes and 64 levels. Pass other `SandboxLimits` to `ScriptSandbox.create` to change them.
- **Queries run as the viewer.** Script queries go through the normal data source path with the viewer's permissions. The script sees reduced stats, never raw frames.

Known gap: QuickJS can't stop a script inside a single native call, such as filling a very large array, so the time budget can run over until the memory limit stops the script. Running the sandbox in a Web Worker would remove that, and the script API wouldn't change.

## Lower-level API

`ScriptSandbox` runs one script and returns serialized trees. `ScriptHost` wraps a sandbox as an external store for `useSyncExternalStore`. Use these to build a different renderer or to run scripts outside React.
