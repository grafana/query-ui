---
'@grafana/query-ui-scripthost': minor
---

Script components exported from `@grafana/ui` now take the prop names and defaults of the components they're named after. Breaking changes for scripts:

- `Box` takes `backgroundColor`, `borderStyle`, `borderColor` and `borderRadius` in place of `background` and `border`. `borderStyle` no longer sets a border color and radius of its own.
- `Stack`'s `grow` sets flex-grow, as in `@grafana/ui`, rather than `flex`.
- `Text` takes `element` and renders a span unless it's set. The element no longer follows a heading `variant`.
- `Button`, `RadioButtonGroup` and `Badge` use `@grafana/ui`'s defaults: `Button` is primary and medium, `RadioButtonGroup` is medium, and `Badge` has no default color.
