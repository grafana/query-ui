import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { dataQueryKey } from '../hooks/useDataQuery';
import { useTimeRange } from '../hooks/useTimeRange';
import { TimeRangeContextProvider } from './TimeRangeContext';
import { TimeRangeRefresh } from './TimeRangeRefresh';

// Plain buttons in place of RefreshPicker, rendering what TimeRangeRefresh
// passes to it.
vi.mock('@grafana/ui', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  RefreshPicker: (props: {
    isLoading?: boolean;
    loadingText?: string;
    onRefresh?: () => void;
    onIntervalChanged?: (interval: string) => void;
  }) => (
    <>
      <button onClick={props.onRefresh}>
        {props.isLoading ? props.loadingText : 'Refresh'}
      </button>
      <button onClick={() => props.onIntervalChanged?.('1m')}>
        Every minute
      </button>
    </>
  ),
}));

vi.mock('@grafana/plugin-compat/datasources', () => ({
  getDataSourceInstance: vi.fn(),
}));

function RefreshCount() {
  return <span data-testid="count">{useTimeRange().refreshCounter}</span>;
}

function renderRefresh() {
  const queryClient = new QueryClient();

  render(
    <QueryClientProvider client={queryClient}>
      <TimeRangeContextProvider>
        <TimeRangeRefresh />
        <RefreshCount />
      </TimeRangeContextProvider>
    </QueryClientProvider>,
  );

  return queryClient;
}

describe('TimeRangeRefresh', () => {
  it('refreshes the time range when no query is running', async () => {
    renderRefresh();

    // The default time range cache is shared between tests, so count from here.
    const before = Number(screen.getByTestId('count').textContent);

    await userEvent.click(screen.getByRole('button', { name: 'Refresh' }));

    expect(Number(screen.getByTestId('count').textContent)).toBe(before + 1);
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

    const before = screen.getByTestId('count').textContent;
    const button = await screen.findByRole('button', { name: 'Cancel' });
    await userEvent.click(button);

    await waitFor(() => expect(aborted).toHaveBeenCalled());
    expect(screen.getByTestId('count').textContent).toBe(before);
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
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
      fireEvent.click(screen.getByRole('button', { name: 'Every minute' }));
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
