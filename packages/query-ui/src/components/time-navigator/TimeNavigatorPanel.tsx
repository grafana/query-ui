import { css } from '@emotion/css';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  type AbsoluteTimeRange,
  type GrafanaTheme2,
  LoadingState,
  type PanelData,
  type TimeRange,
} from '@grafana/data';
import { IconButton, PanelChrome, useStyles2 } from '@grafana/ui';

import { useParentTimeRange, useTimeRange } from '../../hooks/useTimeRange';
import type { TimeRangeContextState } from '../../time/TimeRangeContext';
import type { VizConfig } from '../VizPanel/PanelBuilders/types';
import { useVizPanel } from '../VizPanel/useVizPanel';
import { defaultTimeNavigatorVizConfig } from './defaultVizConfig';
import { TimeNavigatorGraph } from './TimeNavigatorGraph';
import {
  frameSelection,
  isPan,
  shiftRange,
  toAbsoluteRange,
  toTimeRange,
  toViewRange,
  zoomAnchor,
  zoomRange,
} from './timeNavigatorModel';
import { TimeNavigatorRangePicker } from './TimeNavigatorRangePicker';

export interface TimeNavigatorPanelProps {
  /**
   * The data the graph shows. Query it below the navigator's own
   * `TimeRangeContextProvider`, so it covers the navigator's time range and
   * not the range the navigator selects.
   */
  data?: PanelData;
  /**
   * How the graph looks. Defaults to a filled time series with no legend and
   * no y axis. Pass a `timeseries` config: the navigator relies on that
   * panel's drag-select.
   */
  vizConfig?: VizConfig;
  /** Height of the graph, in pixels. Defaults to 100. */
  height?: number;
  /** Panel title, shown at the start of the header. */
  title?: string;
}

/**
 * The time navigator for data you query yourself, for example to add
 * annotations to it or to transform it. `TimeNavigator` is the shortcut for a
 * graph that only needs a list of queries.
 *
 * Render it inside a `TimeRangeContextProvider` of its own, nested in the one
 * it selects for. The inner provider holds the navigator's time range, which
 * the hooks below it query and which the toolbar moves and zooms. The
 * selection sets the outer range.
 *
 * ```tsx
 * <TimeRangeContextProvider initFrom="now-7d" cacheKey="requests-navigator">
 *   <RequestsNavigator />
 * </TimeRangeContextProvider>
 *
 * function RequestsNavigator() {
 *   const { data } = useDataQuery({ queries });
 *   const deploys = useAnnotationQuery({ query: deploysQuery });
 *   const panelData = useApplyAnnotations(data, deploys.data);
 *
 *   return <TimeNavigatorPanel title="Requests" data={panelData} />;
 * }
 * ```
 *
 * The `cacheKey` keeps the navigator's range when it unmounts, for example
 * while a `TimeNavigatorToggleButton` hides it. The navigator follows the
 * time zone of the outer range and refreshes when it does.
 */
export function TimeNavigatorPanel({
  data,
  vizConfig = defaultTimeNavigatorVizConfig,
  height = 100,
  title,
}: TimeNavigatorPanelProps) {
  const styles = useStyles2(getStyles);
  const selection = useSelection();
  const own = useTimeRange();
  const view = own.value;
  const selectionRange = useMemo(
    () => toAbsoluteRange(selection.value),
    [selection.value],
  );

  const panel = useVizPanel({ vizConfig, data });

  useFollowRefresh(selection.refreshCounter, own.onRefresh);

  const { onChangeTimeRange: onChangeSelection } = selection;
  const onSelect = useCallback(
    (range: AbsoluteTimeRange) => onChangeSelection(toTimeRange(range)),
    [onChangeSelection],
  );

  const { onChangeTimeRange: onChangeNavigator } = own;
  const changeView = useCallback(
    (next: AbsoluteTimeRange, current: TimeRange, allowFuture = false) => {
      onChangeNavigator(toViewRange(next, current, Date.now(), allowFuture));
    },
    [onChangeNavigator],
  );

  // Range changes from the panel itself: an x-axis pan, a double-click zoom
  // out, or its zoom to data button
  const onChangeView = useCallback(
    (range: AbsoluteTimeRange) =>
      changeView(range, view, isPan(range, toAbsoluteRange(view))),
    [changeView, view],
  );

  const zoom = (factor: number) => {
    const anchor = zoomAnchor(view, selectionRange, factor);
    changeView(zoomRange(toAbsoluteRange(view), factor, anchor), view);
  };

  const move = (direction: -1 | 1) => {
    changeView(shiftRange(toAbsoluteRange(view), direction / 2), view);
  };

  const onShowSelection = useCallback(
    () => changeView(frameSelection(selectionRange), view),
    [changeView, selectionRange, view],
  );

  return (
    <PanelChrome
      title={title}
      loadingState={panel.isLoading ? LoadingState.Loading : undefined}
      onCancelQuery={panel.onCancelQuery}
      actions={
        <div className={styles.actions}>
          <IconButton
            name="crosshair"
            tooltip="Zoom in and center on selection"
            onClick={onShowSelection}
          />
          <IconButton
            name="angle-left"
            tooltip="Move the navigator back"
            onClick={() => move(-1)}
          />
          <TimeNavigatorRangePicker
            value={view}
            timeZone={own.timeZone}
            onChange={onChangeNavigator}
          />
          <IconButton
            name="angle-right"
            tooltip="Move the navigator forward"
            onClick={() => move(1)}
          />
          <IconButton
            name="search-minus"
            tooltip="Zoom out the navigator"
            onClick={() => zoom(2)}
          />
          <IconButton
            name="search-plus"
            tooltip="Zoom in the navigator"
            onClick={() => zoom(0.5)}
          />
        </div>
      }
    >
      <TimeNavigatorGraph
        panel={panel}
        view={view}
        selection={selectionRange}
        timeZone={own.timeZone}
        height={height}
        onSelect={onSelect}
        onChangeView={onChangeView}
        onShowSelection={onShowSelection}
      />
    </PanelChrome>
  );
}

/**
 * The time range around the navigator's own provider, which the selection
 * sets.
 */
function useSelection(): TimeRangeContextState {
  const selection = useParentTimeRange();

  if (!selection) {
    throw new Error(
      'TimeNavigatorPanel needs a TimeRangeContextProvider of its own, nested inside the one it selects for.',
    );
  }

  return selection;
}

/**
 * Refreshes the navigator's range whenever the range around it refreshes, so
 * the refresh picker and auto-refresh move both of them along.
 */
function useFollowRefresh(outerCounter: number, onRefresh: () => void) {
  const seen = useRef(outerCounter);

  useEffect(() => {
    if (seen.current !== outerCounter) {
      seen.current = outerCounter;
      onRefresh();
    }
  }, [outerCounter, onRefresh]);
}

const getStyles = (theme: GrafanaTheme2) => ({
  actions: css({
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(0.5),
  }),
});
