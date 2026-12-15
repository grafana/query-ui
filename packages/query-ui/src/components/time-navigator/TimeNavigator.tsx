import type { DataQuery } from '@grafana/schema';

import { useDataQuery } from '../../hooks/useDataQuery';
import { TimeRangeContextProvider } from '../../time/TimeRangeContext';
import {
  TimeNavigatorPanel,
  type TimeNavigatorPanelProps,
} from './TimeNavigatorPanel';

export interface TimeNavigatorProps<
  T extends DataQuery = DataQuery,
> extends Omit<TimeNavigatorPanelProps, 'data'> {
  /**
   * The queries the graph shows. They run over the navigator's own time range,
   * not over the range it selects.
   */
  queries: T[];
  /** Max data points for the queries. Defaults to the `useDataQuery` default. */
  maxDataPoints?: number;
  /** Start of the navigator's own time range when it mounts. Defaults to `now-24h`. */
  initFrom?: string;
  /** End of the navigator's own time range when it mounts. Defaults to `now`. */
  initTo?: string;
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
 * its queries. To query the data yourself, for example to add annotations, use
 * `TimeNavigatorPanel`.
 */
export function TimeNavigator<T extends DataQuery>({
  initFrom = 'now-24h',
  initTo = 'now',
  cacheKey = 'time-navigator',
  ...props
}: TimeNavigatorProps<T>) {
  return (
    <TimeRangeContextProvider
      initFrom={initFrom}
      initTo={initTo}
      cacheKey={cacheKey}
    >
      <TimeNavigatorQueries {...props} />
    </TimeRangeContextProvider>
  );
}

/** Runs the queries over the navigator's own range, inside its provider. */
function TimeNavigatorQueries<T extends DataQuery>({
  queries,
  maxDataPoints,
  ...panelProps
}: Omit<TimeNavigatorProps<T>, 'initFrom' | 'initTo' | 'cacheKey'>) {
  const { data } = useDataQuery({ queries, maxDataPoints });

  return <TimeNavigatorPanel {...panelProps} data={data} />;
}
