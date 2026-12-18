---
'@grafana/query-ui-scripthost': minor
---

Script components exported from `@grafana/ui` accept more of their components' values and props:

- `Stack` takes `rowGap`, `columnGap`, the reverse directions, `wrap` values and the full `alignItems` and `justifyContent` lists.
- `Box` takes margins, per-side padding, `gap`, `direction`, `alignItems`, `justifyContent`, `display`, `boxShadow`, the `elevated` background, and status background and border colors.
- `Text` takes the newer variants (`xxl` to `sm`, `code`), the `light` weight, the `link` and `maxContrast` colors, `truncate`, `tabular` and `textAlignment`.
- `Button` takes the `accent` variant, the `xs` size, `iconPlacement` and `fullWidth`.
- `Badge` takes the `brand` color.
- `RadioButtonGroup` takes `disabled`, `disabledOptions` and `fullWidth`.
- `Switch` takes `disabled` and `invalid`.
