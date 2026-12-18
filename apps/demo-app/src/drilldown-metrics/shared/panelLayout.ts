import type { SelectableValue } from '@grafana/data';
import type { GridPanelLayoutProps } from '@grafana/query-ui';

export type LayoutMode = 'grid' | 'rows';

export const layoutOptions: Array<SelectableValue<LayoutMode>> = [
  { label: 'Grid', value: 'grid' },
  { label: 'Rows', value: 'rows' },
];

/** Grid fits as many columns as possible, rows stacks the panels in a single column. */
export const GRID_SIZING: Record<LayoutMode, Pick<GridPanelLayoutProps, 'columns' | 'minColumnWidth'>> = {
  grid: { minColumnWidth: 400 },
  rows: { columns: 1 },
};
