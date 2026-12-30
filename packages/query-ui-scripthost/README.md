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
import { useState } from '@grafana/react';
import { Button } from '@grafana/ui';
import { Panel } from '@grafana/query-ui';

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

Scripts import from three modules, each named after the package its exports stand in for. Every export is also a global. No other module can be imported, and importing a name from the wrong module fails with an error that names the right one.

| Module              | Export                                   | What it does                                                                                                             |
| ------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `@grafana/react`    | `useState(initial)`                      | Component state, as in React                                                                                             |
|                     | `useEffect(fn, deps)`                    | Side effects with cleanups, as in React                                                                                  |
|                     | `useMemo`, `useCallback`                 | Memoized values and functions, as in React                                                                               |
|                     | `h`, `Fragment`                          | The JSX factory. JSX compiles to these, so scripts only import them to call `h` directly.                                |
| `@grafana/ui`       | `Stack`, `Box`                           | Layout (`direction`, `gap`, `alignItems`, `justifyContent`, `wrap`, `grow`; `padding`, `borderStyle`, `backgroundColor`) |
|                     | `Text`, `Badge`                          | Text and status labels                                                                                                   |
|                     | `Button`, `RadioButtonGroup`, `Switch`   | Controls. Handlers get plain values: nothing for `onClick`, the value for `onChange`.                                    |
| `@grafana/query-ui` | `GridPanelLayout`, `GridPanelLayoutItem` | Panel grid (`columns`, `minColumnWidth`, `rowHeight`, `gap`, `fillHeight`; items take `colSpan`, `rowSpan`)              |
|                     | `Panel`                                  | A query-ui `VizPanel` with `viz`, `title`, `query`, `unit`, `thresholds`, `options`, `actions`, and more                 |
|                     | `useQuery(query)`                        | Reduced results for a query: `{ state, series: [{ name, labels, last, mean, min, max }] }`                               |
|                     | `useTimeRange()`                         | The current time range as `{ from, to }` strings                                                                         |

The `@grafana/ui` exports take the prop names, values and defaults of the components they're named after, so what you know about `@grafana/ui` applies to scripts too. They accept a subset of each component's props. `Stack` and `Box` layout props take a value or `@grafana/ui`'s responsive form, such as `gap={{ xs: 1, md: 2 }}`. Both also take its flex and size props (`grow`, `shrink`, `basis`, `flex`, `width`, `minWidth`, `maxWidth`, `height`, `minHeight`, `maxHeight`). Sizes are numbers in theme spacing units, where `width={40}` is 320px, or plain CSS lengths such as `'50%'`; `calc()` and other CSS functions are dropped.

`SCRIPT_MODULES` in `src/sandbox/api.ts` lists every export by module. The props each component accepts are in `src/renderer/ScriptNodes.tsx`.

## Security model

- **No host access.** The QuickJS VM has no DOM, network, storage, timers or host objects. Data crosses the boundary only as JSON strings.
- **Allowlisted rendering.** The host renders only known components and reads only expected props: enums, clamped numbers, CSS color names and hex values, and allowlisted panel options. Strings render as text. Any other element renders as an error box.
- **Limits.** Each sandbox gets 32MB of memory and a time budget per call: 250ms to load, 100ms per render, 50ms per handler. A render that changes state, from an effect or while rendering, renders again within the same budget, up to 25 times. Trees are capped at 5000 nodes and 64 levels. Pass other `SandboxLimits` to `ScriptSandbox.create` to change them.
- **Queries run as the viewer.** Script queries go through the normal data source path with the viewer's permissions. The script sees reduced stats, never raw frames.

Known gap: QuickJS can't stop a script inside a single native call, such as filling a very large array, so the time budget can run over until the memory limit stops the script. Running the sandbox in a Web Worker would remove that, and the script API wouldn't change.

## Lower-level API

`ScriptSandbox` runs one script and returns serialized trees. `ScriptHost` wraps a sandbox as an external store for `useSyncExternalStore`. Use these to build a different renderer or to run scripts outside React.
