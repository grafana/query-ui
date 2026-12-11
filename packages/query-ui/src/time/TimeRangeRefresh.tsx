import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo } from 'react';
import { rangeUtil } from '@grafana/data';
import { config } from '@grafana/runtime';
import { RefreshPicker } from '@grafana/ui';

import { dataQueryKey } from '../hooks/useDataQuery';
import { useTimeRange } from '../hooks/useTimeRange';
import { useUrlState } from '../url/UrlStateContext';
import {
  defaultRefreshIntervals,
  getAllowedIntervals,
  resolveRefreshInterval,
} from './refreshIntervals';

export interface TimeRangeRefreshProps {
  /** Intervals to offer. Defaults to 5s to 1d. */
  intervals?: string[];
  /** Hides intervals below this. Defaults to the instance's `min_refresh_interval`. Use `0s` for none. */
  minRefreshInterval?: string;
}

/**
 * Refresh button with an auto-refresh interval picker. While any data query is
 * running the button turns into a cancel button that cancels them all. Needs a
 * `QueryClientProvider` above it.
 *
 * The interval is synced to the `refresh` url key. A url interval that isn't
 * offered rounds down to the closest one that is.
 */
export function TimeRangeRefresh({
  intervals = defaultRefreshIntervals,
  minRefreshInterval = config.minRefreshInterval,
}: TimeRangeRefreshProps = {}) {
  const ctx = useTimeRange();
  const queryClient = useQueryClient();
  const [urlState, setUrlState] = useUrlState<{ refresh?: string }>([
    'refresh',
  ]);
  const isLoading = useIsFetching({ queryKey: [dataQueryKey] }) > 0;

  const allowed = useMemo(
    () => getAllowedIntervals({ intervals, minInterval: minRefreshInterval }),
    [intervals, minRefreshInterval],
  );

  // The rounded value isn't written back to the url: it's used as is, and the
  // next change the user makes writes it.
  const interval = resolveRefreshInterval({
    value: urlState.refresh,
    intervals: allowed,
  });

  useEffect(() => {
    if (!interval) {
      return;
    }

    // The timer always refreshes: it never cancels queries the user is waiting on.
    const id = window.setInterval(
      ctx.onRefresh,
      rangeUtil.intervalToMs(interval),
    );

    return () => window.clearInterval(id);
  }, [interval, ctx.onRefresh]);

  const { onRefresh } = ctx;
  const onClick = useCallback(() => {
    if (isLoading) {
      void queryClient.cancelQueries({ queryKey: [dataQueryKey] });
    } else {
      onRefresh();
    }
  }, [isLoading, queryClient, onRefresh]);

  const onIntervalChanged = useCallback(
    (next: string) => setUrlState({ refresh: next || undefined }),
    [setUrlState],
  );

  return (
    <RefreshPicker
      value={interval}
      intervals={allowed}
      isOnCanvas
      isLoading={isLoading}
      text="Refresh"
      loadingText="Cancel"
      onRefresh={onClick}
      onIntervalChanged={onIntervalChanged}
    />
  );
}
