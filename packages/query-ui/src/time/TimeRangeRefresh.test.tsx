import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { act } from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';

import { CacheProvider } from '../caching/CacheContext';
import { MemoryCache } from '../caching/MemoryCache';
import { dataQueryKey } from '../hooks/useDataQuery';
import { useTimeRange } from '../hooks/useTimeRange';
import { UrlStateProvider } from '../url/UrlStateContext';
import { TimeRangeContextProvider } from './TimeRangeContext';
import {
  TimeRangeRefresh,
  type TimeRangeRefreshProps,
} from './TimeRangeRefresh';

// Plain elements in place of RefreshPicker, rendering what TimeRangeRefresh
// passes to it and letting a test pick an interval.
vi.mock('@grafana/ui', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  RefreshPicker: (props: {
    value?: string;
    intervals?: string[];
    isLoading?: boolean;
    loadingText?: string;
    onRefresh?: () => void;
    onIntervalChanged?: (interval: string) => void;
  }) => (
    <>
      <button onClick={props.onRefresh}>
        {props.isLoading ? props.loadingText : 'Refresh'}
      </button>
      <span data-testid="interval">{props.value}</span>
      <span data-testid="intervals">{props.intervals?.join(',')}</span>
      <button onClick={() => props.onIntervalChanged?.('1m')}>pick 1m</button>
      <button onClick={() => props.onIntervalChanged?.('')}>pick off</button>
    </>
  ),
}));

vi.mock('@grafana/plugin-compat/datasources', () => ({
  getDataSourceInstance: vi.fn(),
}));

function RefreshCount() {
  return <span data-testid="count">{useTimeRange().refreshCounter}</span>;
}

function Search() {
  return <span data-testid="search">{useLocation().search}</span>;
}

// `minRefreshInterval` is `0s` unless a test overrides it, so the instance's
// real `min_refresh_interval` doesn't matter.
function renderRefresh({
  url = '/',
  ...props
}: TimeRangeRefreshProps & { url?: string } = {}) {
  const queryClient = new QueryClient();

  render(
    <MemoryRouter initialEntries={[url]}>
      <UrlStateProvider>
        <CacheProvider cache={new MemoryCache()}>
          <QueryClientProvider client={queryClient}>
            <TimeRangeContextProvider>
              <TimeRangeRefresh minRefreshInterval="0s" {...props} />
              <RefreshCount />
              <Search />
            </TimeRangeContextProvider>
          </QueryClientProvider>
        </CacheProvider>
      </UrlStateProvider>
    </MemoryRouter>,
  );

  return queryClient;
}

describe('TimeRangeRefresh', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('refreshes the time range when no query is running', async () => {
    renderRefresh();

    await userEvent.click(screen.getByRole('button', { name: 'Refresh' }));

    expect(screen.getByTestId('count').textContent).toBe('1');
  });

  it('cancels running data queries instead of refreshing', async () => {
    const queryClient = renderRefresh();
    const aborted = vi.fn();

    // Never settles, so the query stays running until it is canceled.
    void queryClient
      .fetchQuery({
        queryKey: [dataQueryKey, 'test'],
        queryFn: ({ signal }) =>
          new Promise<never>(() => signal.addEventListener('abort', aborted)),
      })
      .catch(() => {});

    const button = await screen.findByRole('button', { name: 'Cancel' });
    await userEvent.click(button);

    await waitFor(() => expect(aborted).toHaveBeenCalled());
    expect(screen.getByTestId('count').textContent).toBe('0');
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
  });

  it('should refresh on the interval from the url', () => {
    vi.useFakeTimers();
    renderRefresh({ url: '/?refresh=1m' });

    expect(screen.getByTestId('interval').textContent).toBe('1m');

    act(() => vi.advanceTimersByTime(60000));

    expect(screen.getByTestId('count').textContent).toBe('1');
  });

  it('should write the picked interval to the url', async () => {
    renderRefresh();

    await userEvent.click(screen.getByRole('button', { name: 'pick 1m' }));

    expect(screen.getByTestId('search').textContent).toBe('?refresh=1m');
    expect(screen.getByTestId('interval').textContent).toBe('1m');
  });

  it('should remove the url key when auto refresh is turned off', async () => {
    renderRefresh({ url: '/?refresh=1m' });

    await userEvent.click(screen.getByRole('button', { name: 'pick off' }));

    expect(screen.getByTestId('search').textContent).toBe('');
    expect(screen.getByTestId('interval').textContent).toBe('');
  });

  it('should hide intervals below the minimum', () => {
    renderRefresh({ minRefreshInterval: '1m' });

    expect(screen.getByTestId('intervals').textContent).toBe(
      '1m,5m,15m,30m,1h,2h,1d',
    );
  });

  it('should round a url interval below the minimum up to it', () => {
    renderRefresh({ url: '/?refresh=5s', minRefreshInterval: '1m' });

    expect(screen.getByTestId('interval').textContent).toBe('1m');
    // The rounded value isn't written back on load.
    expect(screen.getByTestId('search').textContent).toBe('?refresh=5s');
  });

  it('should round a url interval down to an offered one', () => {
    renderRefresh({ url: '/?refresh=2m', intervals: ['30s', '1m', '5m'] });

    expect(screen.getByTestId('intervals').textContent).toBe('30s,1m,5m');
    expect(screen.getByTestId('interval').textContent).toBe('1m');
  });

  describe('auto refresh while the tab is hidden', () => {
    function setVisibility(state: DocumentVisibilityState) {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => state,
      });
    }

    function count() {
      return Number(screen.getByTestId('count').textContent);
    }

    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
      // Remove the own property so later tests see the real, visible tab.
      delete (document as { visibilityState?: unknown }).visibilityState;
      delete (window as { __grafanaImageRendererMessageChannel?: unknown })
        .__grafanaImageRendererMessageChannel;
    });

    function startAutoRefresh() {
      renderRefresh();
      fireEvent.click(screen.getByRole('button', { name: 'pick 1m' }));
    }

    it('should refresh on each tick while the tab is visible', () => {
      startAutoRefresh();
      const before = count();

      act(() => vi.advanceTimersByTime(60000));

      expect(count()).toBe(before + 1);
    });

    it('should not refresh while the tab is hidden', () => {
      startAutoRefresh();
      const before = count();
      setVisibility('hidden');

      act(() => vi.advanceTimersByTime(180000));

      expect(count()).toBe(before);
    });

    it('should refresh once when the tab becomes visible after a skipped tick', () => {
      startAutoRefresh();
      const before = count();
      setVisibility('hidden');
      act(() => vi.advanceTimersByTime(180000));

      setVisibility('visible');
      act(() => document.dispatchEvent(new Event('visibilitychange')));
      act(() => document.dispatchEvent(new Event('visibilitychange')));

      expect(count()).toBe(before + 1);
    });

    it('should not refresh when the tab becomes visible without a skipped tick', () => {
      startAutoRefresh();
      const before = count();
      setVisibility('hidden');
      act(() => vi.advanceTimersByTime(30000));

      setVisibility('visible');
      act(() => document.dispatchEvent(new Event('visibilitychange')));

      expect(count()).toBe(before);
    });

    it('should not start the timer in the image renderer', () => {
      (
        window as { __grafanaImageRendererMessageChannel?: unknown }
      ).__grafanaImageRendererMessageChannel = () => {};
      startAutoRefresh();
      const before = count();

      act(() => vi.advanceTimersByTime(180000));

      expect(count()).toBe(before);
    });
  });
});
