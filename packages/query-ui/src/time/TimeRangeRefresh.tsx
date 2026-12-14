import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { rangeUtil } from '@grafana/data';
import { RefreshPicker } from '@grafana/ui';

import { dataQueryKey } from '../hooks/useDataQuery';
import { useTimeRange } from '../hooks/useTimeRange';

/**
 * Refresh button with an auto-refresh interval picker. While any data query is
 * running the button turns into a cancel button that cancels them all. Needs a
 * `QueryClientProvider` above it. Auto refresh pauses while the browser tab is
 * hidden and refreshes once when it is shown again. It is off in the Grafana
 * image renderer.
 */
export function TimeRangeRefresh() {
  const ctx = useTimeRange();
  const queryClient = useQueryClient();
  const [interval, setInterval] = useState('');
  const isLoading = useIsFetching({ queryKey: [dataQueryKey] }) > 0;
  const { onRefresh } = ctx;

  // Set when a timer tick is skipped because the tab is hidden.
  const missedTick = useRef(false);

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

  return (
    <RefreshPicker
      value={interval}
      isOnCanvas
      isLoading={isLoading}
      text="Refresh"
      loadingText="Cancel"
      onRefresh={onClick}
      onIntervalChanged={setInterval}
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
