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

import { useTimeRange } from '../../hooks/useTimeRange';
import type { TimeRangeContextState } from '../../time/TimeRangeContext';
import type { VizConfig } from '../VizPanel/PanelBuilders/types';
import { useVizPanel } from '../VizPanel/useVizPanel';
import { defaultTimeNavigatorVizConfig } from './defaultVizConfig';
import { TimeNavigatorGraph } from './TimeNavigatorGraph';
import {
  frameSelection,
  isPan,
  type SelectionColor,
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
  /** Defaults to `light-blue`. Use `text` for the theme's text color. */
  selectionColor?: SelectionColor;
  /** Height of the graph, in pixels. Defaults to 100. */
  height?: number;
  /** Panel title, shown at the start of the header. */
  title?: string;
}

/**
 * A graph that works as a time range picker for the view around it. Dragging
 * across the graph selects a time range, drawn as a region annotation that can
 * be moved and resized, and every change to it sets the time range around the
 * navigator.
 *
 * Render it inside a `TimeRangeContextProvider` of its own, nested in the one
 * it selects for. The inner provider holds the navigator's own time range: the
 * hooks below it query that range, and the header buttons move and zoom it.
 * The graph pans the range from the x axis and zooms it out on a double-click.
 * With a `UrlStateProvider` above, wrap the navigator's provider in one with a
 * `namespace`, so its range syncs to keys of its own, such as
 * `navigator-from`/`navigator-to`, instead of the outer range's.
 *
 * ```tsx
 * <UrlStateProvider namespace="navigator">
 *   <TimeRangeContextProvider initFrom="now-7d" cacheKey="requests-navigator">
 *     <RequestsNavigator />
 *   </TimeRangeContextProvider>
 * </UrlStateProvider>
 *
 * function RequestsNavigator() {
 *   const { data } = useDataQuery({ queries });
 *   const deploys = useAnnotationQuery({ query: deploysQuery });
 *   const panelData = useApplyAnnotations(data, deploys.data);
 *
 *   return <TimeNavigatorPanel title="Requests" data={panelData} selectionColor="text" />;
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
  selectionColor,
  height = 100,
  title,
}: TimeNavigatorPanelProps) {
  const styles = useStyles2(getStyles);
  const own = useTimeRange();
  const selection = getSelection(own);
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
        selectionColor={selectionColor}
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
function getSelection(own: TimeRangeContextState): TimeRangeContextState {
  if (!own.parent) {
    throw new Error(
      'TimeNavigatorPanel needs a TimeRangeContextProvider of its own, nested inside the one it selects for.',
    );
  }

  return own.parent;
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
