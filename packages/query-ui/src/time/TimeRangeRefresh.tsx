import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef } from 'react';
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
 * `QueryClientProvider` above it. Auto refresh pauses while the browser tab is
 * hidden and refreshes once when it is shown again. It is off in the Grafana
 * image renderer.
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
  const { onRefresh } = ctx;

  // Set when a timer tick is skipped because the tab is hidden.
  const missedTick = useRef(false);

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
    if (!interval || isImageRenderer()) {
      return;
    }

    // The timer always refreshes: it never cancels queries the user is waiting on.
    const onTick = () => {
      if (isTabVisible()) {
        onRefresh();
        return;
      }

      missedTick.current = true;
    };

    // Catch up once when the tab comes back after a skipped tick.
    const onVisibilityChange = () => {
      if (missedTick.current && isTabVisible()) {
        missedTick.current = false;
        onRefresh();
      }
    };

    const id = window.setInterval(onTick, rangeUtil.intervalToMs(interval));
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      missedTick.current = false;
    };
  }, [interval, onRefresh]);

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

function isTabVisible() {
  return (
    document.visibilityState === undefined ||
    document.visibilityState === 'visible'
  );
}

// The Grafana image renderer sets this function on the window it renders in.
function isImageRenderer() {
  return (
    typeof window !== 'undefined' &&
    typeof (window as { __grafanaImageRendererMessageChannel?: unknown })
      .__grafanaImageRendererMessageChannel === 'function'
  );
}
