<!-- hatch:begin v1 -->

# @grafana/query-ui-scripthost - Agent Guide

Runs dashboard scripts (TSX) in a QuickJS WebAssembly sandbox and renders their output with `@grafana/query-ui` and `@grafana/ui` components. The demo lives in `apps/demo-app/src/scripted-dashboard`.

## Build & Run

```bash
pnpm run build      # Build the package (tsc, tsconfig.build.json)
pnpm run typecheck  # Type-check, tests included
pnpm run dev        # Watch mode
pnpm run test       # Run vitest (jsdom)
pnpm run lint       # Run eslint over src/
```

## Key Files

| File                           | Purpose                                                                  |
| ------------------------------ | ------------------------------------------------------------------------ |
| `src/sandbox/prelude.ts`       | Runs inside QuickJS: JSX factory, hooks, handler ids, tree serialization |
| `src/sandbox/ScriptSandbox.ts` | Host side of the VM: compile, limits, JSON-only calls                    |
| `src/sandbox/api.ts`           | The script contract: module exports and serialized types                 |
| `src/renderer/ScriptNodes.tsx` | Allowlisted host components and prop validation                          |
| `src/renderer/vizConfig.ts`    | Panel option and field config allowlists                                 |
| `src/ScriptHost.ts`            | External store wrapping one sandbox                                      |
| `src/ScriptedDashboard.tsx`    | React entry point; feeds query results to the script                     |

## Security rules

The renderer is the security boundary. When you add a component or prop:

- Read every prop through the readers in `src/renderer/props.ts`. Never spread script props onto a React or DOM element.
- Never accept `className`, `style`, `href`, `src`, HTML strings or `dangerouslySetInnerHTML` from a script.
- Pass handlers only plain values (strings, numbers, booleans, null), never DOM events or host objects.
- Add the name to `HOST_COMPONENTS` and to its module in `SCRIPT_MODULES` (`src/sandbox/api.ts`), and cover the new prop handling with a test. Components that map to `@grafana/ui` go in `@grafana/ui`; query-ui ones go in `@grafana/query-ui`.

## Package Conventions

- All exports go through `src/index.ts`
- Use TypeScript strict mode (inherited from `tsconfig.base.json`)
- Run `pnpm run typecheck` before completing any task
- Add tests next to source as `*.test.ts` / `*.test.tsx`

## Publishing

This package publishes to npmjs.org via OIDC trusted publishing.
`publishConfig` is set to `access: public`.

Before the first release:

1. Bootstrap the package on npm with the `initial-publish` skill, then register this package as a trusted publisher on npmjs.com against `grafana/query-ui` + `release.yml` + the `release` environment.
2. Add a changeset (`pnpm changeset`) describing the change.
3. Merging to `main` opens a release PR; merging that PR publishes.

<!-- hatch:end v1 -->
