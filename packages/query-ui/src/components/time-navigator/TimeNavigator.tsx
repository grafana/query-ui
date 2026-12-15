import { css } from '@emotion/css';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  type AbsoluteTimeRange,
  type GrafanaTheme2,
  LoadingState,
  type TimeRange,
} from '@grafana/data';
import type { DataQuery } from '@grafana/schema';
import { IconButton, PanelChrome, useStyles2 } from '@grafana/ui';

import { useDataQuery } from '../../hooks/useDataQuery';
import { useTimeRange } from '../../hooks/useTimeRange';
import {
  TimeRangeContextProvider,
  type TimeRangeContextState,
} from '../../time/TimeRangeContext';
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

export interface TimeNavigatorProps<T extends DataQuery = DataQuery> {
  /**
   * The queries the graph shows. They run over the navigator's own time range,
   * not over the range it selects.
   */
  queries: T[];
  /** Max data points for the queries. Defaults to the `useDataQuery` default. */
  maxDataPoints?: number;
  /**
   * How the graph looks. Defaults to a filled time series with no legend and
   * no y axis. Pass a `timeseries` config: the navigator relies on that
   * panel's drag-select.
   */
  vizConfig?: VizConfig;
  /** Start of the navigator's own time range when it mounts. Defaults to `now-24h`. */
  initFrom?: string;
  /** End of the navigator's own time range when it mounts. Defaults to `now`. */
  initTo?: string;
  /** Height of the graph, in pixels. Defaults to 100. */
  height?: number;
  /** Panel title, shown at the start of the header. */
  title?: string;
  /**
   * Remembers the navigator's time range under this key across remounts, like
   * the `cacheKey` of `TimeRangeContextProvider`. Give each navigator on a page
   * its own key. Defaults to `time-navigator`.
   */
  cacheKey?: string;
}

/**
 * A graph that works as a time range picker for the view around it. Dragging
 * across the graph selects a time range, drawn as a region annotation that can
 * be moved and resized, and every change to it sets the time range of the
 * closest `TimeRangeContextProvider` above the navigator.
 *
 * The navigator has a time range of its own, which its graph and its queries
 * use. Its toolbar moves and zooms that range, and the graph pans it from the x
 * axis and zooms it out on a double-click. With a `UrlStateProvider` above, the
 * navigator's range syncs to the next free pair of url keys, such as
 * `from2`/`to2`.
 *
 * Needs a `TimeRangeContextProvider` above it, and a `QueryClientProvider` for
 * its queries.
 */
export function TimeNavigator<T extends DataQuery>({
  initFrom = 'now-24h',
  initTo = 'now',
  cacheKey = 'time-navigator',
  ...props
}: TimeNavigatorProps<T>) {
  const selection = useTimeRange();

  return (
    <TimeRangeContextProvider
      initFrom={initFrom}
      initTo={initTo}
      timeZone={selection.timeZone}
      cacheKey={cacheKey}
    >
      <TimeNavigatorContent {...props} selection={selection} />
    </TimeRangeContextProvider>
  );
}

interface TimeNavigatorContentProps<T extends DataQuery> extends Omit<
  TimeNavigatorProps<T>,
  'initFrom' | 'initTo' | 'cacheKey'
> {
  /** The time range around the navigator, which the selection sets. */
  selection: TimeRangeContextState;
}

function TimeNavigatorContent<T extends DataQuery>({
  queries,
  maxDataPoints,
  vizConfig = defaultTimeNavigatorVizConfig,
  height = 100,
  title,
  selection,
}: TimeNavigatorContentProps<T>) {
  const styles = useStyles2(getStyles);
  const own = useTimeRange();
  const view = own.value;
  const selectionRange = useMemo(
    () => toAbsoluteRange(selection.value),
    [selection.value],
  );

  const { data } = useDataQuery({ queries, maxDataPoints });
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
