---
'@grafana/query-ui': minor
---

Add sizing props to `GridPanelLayout`, so you describe a grid without CSS grid strings:

- `columns` sets a fixed number of equal columns.
- `minColumnWidth` fits as many columns as the width allows (default 400).
- `rowHeight` sets the row height in pixels (default 320).
- `gap` sets the row and column gap.

`GridPanelLayoutItem` takes `colSpan` and `rowSpan`.

```tsx
<GridPanelLayout columns={3} rowHeight={240} gap={2}>
  <GridPanelLayoutItem colSpan={2}>
    <VizPanel … />
  </GridPanelLayoutItem>
  <VizPanel … />
</GridPanelLayout>
```

Add `fillHeight`, which grows the rows to share the parent's height, so panels fit the screen or a container. Rows never shrink below `rowHeight`. When they don't fit, the grid scrolls. The parent needs a definite height; without one, the rows stay at `rowHeight`.

Below the `md` breakpoint, a grid sized with these props becomes a single column, and items drop their column spans. The `md` prop takes the new props too, for example `md={{ columns: 2 }}` or `md={{ fillHeight: false }}`.

The CSS props (`templateColumns`, `autoRows`, `rowGap`, `columnGap`) still work and override the new props. Grids that use them keep their columns below `md`. A default grid's columns now shrink to fit containers narrower than 400px, instead of overflowing.

`LazyLoader` now applies `rootMargin` inside scrolling ancestors too, in browsers that support `IntersectionObserver` `scrollMargin`.
