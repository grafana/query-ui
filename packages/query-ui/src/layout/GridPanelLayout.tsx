import { css, cx } from '@emotion/css';
import { Children, type CSSProperties, type ReactNode, useMemo } from 'react';
import type { GrafanaTheme2 } from '@grafana/data';
import { useTheme2 } from '@grafana/ui';

import { LazyLoader } from './LazyLoader';

type AlignValue = CSSProperties['alignItems'];
type JustifyItemsValue = CSSProperties['justifyItems'];
type JustifyContentValue = CSSProperties['justifyContent'];

const DEFAULT_MIN_COLUMN_WIDTH = 400;
const DEFAULT_ROW_HEIGHT = 320;
const DEFAULT_GAP = 1;

/**
 * Layout options. Set them on {@link GridPanelLayout}, or in its `md` prop to
 * override them below the `md` breakpoint.
 *
 * The sizing props (`columns`, `minColumnWidth`, `rowHeight`, `fillHeight`,
 * `gap`) cover most grids. The raw CSS props (`templateColumns`, `autoRows`,
 * `rowGap`, `columnGap`) are an escape hatch: each one overrides the sizing
 * props it overlaps.
 */
export interface GridPanelLayoutMdOptions {
  /**
   * Number of equal-width columns. Takes priority over `minColumnWidth`.
   *
   * A `colSpan` wider than `columns` adds extra columns, so keep spans within
   * the column count.
   */
  columns?: number;
  /**
   * Minimum column width in pixels. The grid fits as many columns as its width
   * allows and stretches them to fill the row, also when a row has fewer
   * panels than fit. In a grid narrower than this, the one column shrinks to
   * fit. Ignored when `columns` is set.
   *
   * The column count changes with the grid's width, so a `colSpan` can be
   * wider than the current column count. Use `columns` for grids with spans.
   * @default 400
   */
  minColumnWidth?: number;
  /**
   * Row height in pixels. With `fillHeight`, the minimum row height.
   * @default 320
   */
  rowHeight?: number;
  /**
   * Grow the rows to share the grid's height, so panels fill the screen or the
   * parent container instead of using a fixed `rowHeight`.
   *
   * The grid takes its parent's height (`height: 100%`), so the parent needs a
   * definite height: a fixed or viewport height, or a stretched flex or grid
   * item. Each row gets an equal share, and never less than `rowHeight`. When
   * the rows don't fit at `rowHeight`, the grid scrolls.
   *
   * Without a definite parent height, the rows stay at `rowHeight` and the
   * grid grows with its content, as it does without `fillHeight`.
   *
   * The single column below `md` has more rows, which often fall back to
   * `rowHeight` and scroll inside the grid. To let the page scroll instead,
   * set `md={{ fillHeight: false }}`.
   * @default false
   */
  fillHeight?: boolean;
  /**
   * Space between rows and columns, in theme spacing units (1 = 8px).
   * @default 1
   */
  gap?: number;
  /**
   * CSS `grid-template-columns`. Overrides `columns` and `minColumnWidth`.
   */
  templateColumns?: CSSProperties['gridTemplateColumns'];
  /** CSS `grid-template-rows`. */
  templateRows?: CSSProperties['gridTemplateRows'];
  /**
   * CSS `grid-auto-rows`. Overrides `rowHeight` and the row sizing of
   * `fillHeight`.
   */
  autoRows?: CSSProperties['gridAutoRows'];
  /** Space between rows, in theme spacing units. Overrides `gap`. */
  rowGap?: number;
  /** Space between columns, in theme spacing units. Overrides `gap`. */
  columnGap?: number;
  justifyItems?: JustifyItemsValue;
  alignItems?: AlignValue;
  justifyContent?: JustifyContentValue;
}

export interface GridPanelLayoutProps extends GridPanelLayoutMdOptions {
  children: ReactNode;
  className?: string;
  /**
   * Mount each child only once it is near the viewport. Children stay
   * mounted after their first appearance.
   * @default false
   */
  isLazy?: boolean;
  /**
   * How far outside the viewport a lazy child starts loading. Any CSS margin
   * value. Ignored unless `isLazy` is set.
   * @default '100px'
   */
  lazyRootMargin?: string;
  /**
   * Overrides applied when the viewport is narrower than the `md` breakpoint.
   * Options you leave out keep their value from the props above.
   *
   * Below `md`, the grid becomes a single column unless `md` sets its own
   * `columns`, `minColumnWidth` or `templateColumns`. In a single column,
   * items ignore their `colSpan` and `gridColumn`. A grid with a raw
   * `templateColumns` keeps its columns.
   */
  md?: GridPanelLayoutMdOptions;
}

/**
 * CSS grid layout for panels. Each child becomes a grid cell. Wrap a child in
 * {@link GridPanelLayoutItem} to make it span several columns or rows.
 *
 * Size the grid with `columns` or `minColumnWidth`, and `rowHeight`, or set
 * `fillHeight` to stretch the rows to the parent's height.
 *
 * @example
 * <GridPanelLayout columns={3} rowHeight={240} gap={2}>
 *   <GridPanelLayoutItem colSpan={2}>
 *     <VizPanel … />
 *   </GridPanelLayoutItem>
 *   <VizPanel … />
 * </GridPanelLayout>
 */
export function GridPanelLayout({
  children,
  className,
  isLazy = false,
  lazyRootMargin,
  md,
  columns,
  minColumnWidth,
  rowHeight,
  fillHeight,
  gap,
  templateColumns,
  templateRows,
  autoRows,
  rowGap,
  columnGap,
  justifyItems,
  alignItems,
  justifyContent,
}: GridPanelLayoutProps) {
  const theme = useTheme2();

  const layoutClassName = useMemo(
    () =>
      getLayoutClassName(theme, {
        columns,
        minColumnWidth,
        rowHeight,
        fillHeight,
        gap,
        templateColumns,
        templateRows,
        autoRows,
        rowGap,
        columnGap,
        justifyItems,
        alignItems,
        justifyContent,
        md,
      }),
    [
      theme,
      columns,
      minColumnWidth,
      rowHeight,
      fillHeight,
      gap,
      templateColumns,
      templateRows,
      autoRows,
      rowGap,
      columnGap,
      justifyItems,
      alignItems,
      justifyContent,
      md,
    ],
  );

  // toArray gives every child a stable key, so reordering keeps lazy state.
  const items = Children.toArray(children);

  return (
    <div className={cx(layoutClassName, className)}>
      {items.map((child) => {
        if (!isLazy) {
          return child;
        }

        const key =
          typeof child === 'object' && 'key' in child ? child.key : null;

        // The wrapper is the grid cell, so it carries the placement of a
        // GridPanelLayoutItem child rather than the item itself.
        const placement = getItemPlacement(child);

        return (
          <LazyLoader key={key} rootMargin={lazyRootMargin} style={placement}>
            {child}
          </LazyLoader>
        );
      })}
    </div>
  );
}

export interface GridPanelLayoutItemProps {
  children: ReactNode;
  /** Number of columns the item spans. */
  colSpan?: number;
  /** Number of rows the item spans. */
  rowSpan?: number;
  /** CSS `grid-column`, for example `1 / span 2`. Overrides `colSpan`. */
  gridColumn?: CSSProperties['gridColumn'];
  /** CSS `grid-row`, for example `span 2`. Overrides `rowSpan`. */
  gridRow?: CSSProperties['gridRow'];
  className?: string;
}

/**
 * Makes a child span several columns or rows, or places it on specific grid
 * lines. Use it inside {@link GridPanelLayout}.
 */
export function GridPanelLayoutItem({
  children,
  className,
  ...placementProps
}: GridPanelLayoutItemProps) {
  return (
    <div
      className={cx(itemStyle, className)}
      style={resolvePlacement(placementProps)}
    >
      {children}
    </div>
  );
}

type PlacementProps = Pick<
  GridPanelLayoutItemProps,
  'colSpan' | 'rowSpan' | 'gridColumn' | 'gridRow'
>;

function resolvePlacement({
  colSpan,
  rowSpan,
  gridColumn,
  gridRow,
}: PlacementProps): CSSProperties {
  return {
    gridColumn: gridColumn ?? (colSpan ? `span ${colSpan}` : undefined),
    gridRow: gridRow ?? (rowSpan ? `span ${rowSpan}` : undefined),
  };
}

function getItemPlacement(child: ReactNode): CSSProperties | undefined {
  if (
    typeof child === 'object' &&
    child !== null &&
    'type' in child &&
    child.type === GridPanelLayoutItem
  ) {
    return resolvePlacement(child.props as PlacementProps);
  }
  return undefined;
}

interface LayoutStyleOptions extends GridPanelLayoutMdOptions {
  md?: GridPanelLayoutMdOptions;
}

function getLayoutClassName(
  theme: GrafanaTheme2,
  options: LayoutStyleOptions,
): string {
  const gap = options.gap ?? DEFAULT_GAP;

  return css({
    display: 'grid',
    flexGrow: 1,
    gridTemplateColumns:
      getColumnTemplate(options) ?? autoFitColumns(DEFAULT_MIN_COLUMN_WIDTH),
    gridTemplateRows: options.templateRows,
    gridAutoRows:
      options.autoRows ??
      getRowTemplate(
        options.rowHeight ?? DEFAULT_ROW_HEIGHT,
        options.fillHeight ?? false,
      ),
    rowGap: theme.spacing(options.rowGap ?? gap),
    columnGap: theme.spacing(options.columnGap ?? gap),
    justifyItems: options.justifyItems,
    alignItems: options.alignItems,
    justifyContent: options.justifyContent,
    ...getFillHeightStyles(options.fillHeight),
    [theme.breakpoints.down('md')]: getMdStyles(
      theme,
      options,
      options.md ?? {},
    ),
  });
}

function getMdStyles(
  theme: GrafanaTheme2,
  base: GridPanelLayoutMdOptions,
  md: GridPanelLayoutMdOptions,
) {
  const mdColumns = getColumnTemplate(md);
  // A grid sized by the convenience props collapses to one column unless md
  // sets its own columns. Raw templateColumns are left as they are.
  const isSingleColumn =
    md.templateColumns === undefined &&
    (md.columns === 1 ||
      (mdColumns === undefined && base.templateColumns === undefined));

  const resizesRows = md.rowHeight !== undefined || md.fillHeight !== undefined;
  const fillHeight = md.fillHeight ?? base.fillHeight ?? false;
  const rowGap = md.rowGap ?? md.gap;
  const columnGap = md.columnGap ?? md.gap;

  return {
    gridTemplateColumns: isSingleColumn ? fixedColumns(1) : mdColumns,
    gridTemplateRows: md.templateRows,
    gridAutoRows:
      md.autoRows ??
      (resizesRows
        ? getRowTemplate(
            md.rowHeight ?? base.rowHeight ?? DEFAULT_ROW_HEIGHT,
            fillHeight,
          )
        : undefined),
    rowGap: rowGap === undefined ? undefined : theme.spacing(rowGap),
    columnGap: columnGap === undefined ? undefined : theme.spacing(columnGap),
    justifyItems: md.justifyItems,
    alignItems: md.alignItems,
    justifyContent: md.justifyContent,
    ...getFillHeightStyles(md.fillHeight),
    ...(isSingleColumn && singleColumnItemStyles),
  };
}

function getColumnTemplate({
  templateColumns,
  columns,
  minColumnWidth,
}: GridPanelLayoutMdOptions): CSSProperties['gridTemplateColumns'] {
  if (templateColumns !== undefined) {
    return templateColumns;
  }
  if (columns !== undefined) {
    return fixedColumns(columns);
  }
  if (minColumnWidth !== undefined) {
    return autoFitColumns(minColumnWidth);
  }
  return undefined;
}

// A 0 minimum stops wide panel content from stretching its column.
function fixedColumns(count: number) {
  return `repeat(${count}, minmax(0, 1fr))`;
}

// auto-fit collapses empty tracks, so a short row of panels stretches across
// the grid instead of leaving a gap. min() keeps a column from overflowing a
// container narrower than the minimum width.
function autoFitColumns(minWidth: number) {
  return `repeat(auto-fit, minmax(min(${minWidth}px, 100%), 1fr))`;
}

function getRowTemplate(rowHeight: number, fillHeight: boolean) {
  return fillHeight ? `minmax(${rowHeight}px, 1fr)` : `${rowHeight}px`;
}

function getFillHeightStyles(fillHeight: boolean | undefined) {
  if (fillHeight === undefined) {
    return {};
  }
  // With an indefinite parent height, 100% resolves to auto, so the 1fr rows
  // have no free space to share and stay at their minimum.
  return fillHeight
    ? { height: '100%', overflow: 'auto' }
    : { height: 'auto', overflow: 'visible' };
}

const singleColumnItemStyles = {
  // Items place themselves with inline styles, so only !important beats them.
  // A span wider than the single column would add implicit columns.
  '& > *': {
    gridColumn: 'auto !important',
  },
};

// Panels measure their parent and lay themselves out absolutely.
const itemStyle = css({
  position: 'relative',
  minWidth: 0,
  // Fills the lazy wrapper cell; harmless when the item is the cell itself.
  height: '100%',
});
