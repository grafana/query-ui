import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { StrictMode } from 'react';
import { BrowserRouter, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CacheProvider } from '../caching/CacheContext';
import { MemoryCache } from '../caching/MemoryCache';
import { useTimeRange } from '../hooks/useTimeRange';
import type { UrlKeyManager } from '../url/UrlKeyMapper';
import { UrlStateProvider } from '../url/UrlStateContext';
import {
  TimeRangeContextProvider,
  type TimeRangeContextProviderProps,
} from './TimeRangeContext';

/** `name` keeps the readouts apart when a test renders nested providers. */
function ShowTimeRange({ name = 'outer' }: { name?: string }) {
  const {
    from,
    to,
    value,
    timeZone,
    onChangeTimeRange,
    onChangeTimeZone,
    onRefresh,
  } = useTimeRange();

  return (
    <div>
      <span data-testid={`${name}-raw`}>{`${from} to ${to}`}</span>
      <span data-testid={`${name}-evaluated`}>
        {`${value.from.valueOf()}-${value.to.valueOf()}`}
      </span>
      <span data-testid={`${name}-timezone`}>{timeZone}</span>
      <button
        onClick={() =>
          onChangeTimeRange({ ...value, raw: { from: 'now-1h', to: 'now' } })
        }
      >
        {`${name} last 1h`}
      </button>
      <button onClick={onRefresh}>{`${name} refresh`}</button>
      <button onClick={() => onChangeTimeZone('utc')}>{`${name} utc`}</button>
    </div>
  );
}

function renderWithCache(
  cache: MemoryCache,
  props: Partial<TimeRangeContextProviderProps> = {},
) {
  return render(
    <CacheProvider cache={cache}>
      <TimeRangeContextProvider {...props}>
        <ShowTimeRange />
      </TimeRangeContextProvider>
    </CacheProvider>,
  );
}

function renderWithUrl(
  cache: MemoryCache,
  props: Partial<TimeRangeContextProviderProps> = {},
  registry?: UrlKeyManager,
) {
  return render(
    <BrowserRouter>
      <CacheProvider cache={cache}>
        <UrlStateProvider registry={registry}>
          <TimeRangeContextProvider {...props}>
            <ShowTimeRange />
          </TimeRangeContextProvider>
        </UrlStateProvider>
      </CacheProvider>
    </BrowserRouter>,
  );
}

function renderScenarioWithProps(
  initialUrl?: string,
  props: Partial<TimeRangeContextProviderProps> = {},
) {
  window.history.replaceState(null, '', initialUrl ?? '/');

  return render(
    <BrowserRouter>
      <CacheProvider>
        <UrlStateProvider>
          <TimeRangeContextProvider>
            <ShowTimeRange />
            <TimeRangeContextProvider initFrom="now-2d" {...props}>
              <ShowTimeRange name="inner" />
            </TimeRangeContextProvider>
          </TimeRangeContextProvider>
          <GoTo search="?from=now-15m&to=now" />
          <GoTo search="?from=now-2d" />
          <GoTo search="?from=nonsense" />
          <GoBack />
        </UrlStateProvider>
      </CacheProvider>
    </BrowserRouter>,
  );
}

/** Changes the query string the way the rest of the app would. */
function GoTo({ search }: { search: string }) {
  const navigate = useNavigate();

  return (
    <button onClick={() => navigate({ search })}>{`go to ${search}`}</button>
  );
}

function goTo(search: string) {
  fireEvent.click(screen.getByRole('button', { name: `go to ${search}` }));
}

/** Steps back through the router history, the way the back button would. */
function GoBack() {
  const navigate = useNavigate();

  return <button onClick={() => navigate(-1)}>go back</button>;
}

function goBack() {
  fireEvent.click(screen.getByRole('button', { name: 'go back' }));

  // jsdom traverses its session history on queued timeouts and fires popstate
  // on another one, so the fake timers these tests run on have to be let
  // through before the router sees the earlier entry.
  act(() => {
    vi.runAllTimers();
  });
}

function readState(name = 'outer') {
  return {
    raw: screen.getByTestId(`${name}-raw`).textContent,
    evaluated: screen.getByTestId(`${name}-evaluated`).textContent,
  };
}

function selectLast1h(name = 'outer') {
  fireEvent.click(screen.getByRole('button', { name: `${name} last 1h` }));
}

function refresh(name = 'outer') {
  fireEvent.click(screen.getByRole('button', { name: `${name} refresh` }));
}

function selectUtc(name = 'outer') {
  fireEvent.click(screen.getByRole('button', { name: `${name} utc` }));
}

function readTimeZone(name = 'outer') {
  return screen.getByTestId(`${name}-timezone`).textContent;
}

function queryParams() {
  return Object.fromEntries(new URL(window.location.href).searchParams);
}

describe('TimeRangeContextProvider', () => {
  let cache: MemoryCache;

  beforeEach(() => {
    // Freeze time so re-evaluating "now" only moves when a test moves it.
    vi.useFakeTimers();
    cache = new MemoryCache();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  describe('Time range caching', () => {
    it('restores the cached state on remount', () => {
      renderWithCache(cache, { cacheKey: 'test' });
      const before = readState();

      cleanup();
      vi.advanceTimersByTime(1000);
      renderWithCache(cache, { cacheKey: 'test' });

      expect(readState()).toEqual(before);
    });

    it('remembers a changed time range across a remount', () => {
      renderWithCache(cache, { cacheKey: 'test' });
      selectLast1h();

      const changed = readState();
      expect(changed.raw).toBe('now-1h to now');

      cleanup();
      vi.advanceTimersByTime(1000);
      renderWithCache(cache, { cacheKey: 'test' });

      expect(readState()).toEqual(changed);
    });

    it('ignores the cached state once staleTime has passed', () => {
      renderWithCache(cache, { cacheKey: 'test', staleTime: 5000 });
      selectLast1h();
      const before = readState();

      cleanup();
      vi.advanceTimersByTime(5001);
      renderWithCache(cache, { cacheKey: 'test', staleTime: 5000 });

      expect(readState().raw).toBe('now-6h to now');
      expect(readState().evaluated).not.toBe(before.evaluated);
    });

    it('counts staleTime from the last change, not from the first mount', () => {
      renderWithCache(cache, { cacheKey: 'test', staleTime: 5000 });
      vi.advanceTimersByTime(4000);
      selectLast1h();

      const changed = readState();

      cleanup();
      vi.advanceTimersByTime(4000);
      renderWithCache(cache, { cacheKey: 'test', staleTime: 5000 });

      expect(readState()).toEqual(changed);
    });

    it('does not extend staleTime by remounting', () => {
      renderWithCache(cache, { cacheKey: 'test', staleTime: 5000 });
      const before = readState();

      cleanup();
      vi.advanceTimersByTime(4000);
      renderWithCache(cache, { cacheKey: 'test', staleTime: 5000 });
      expect(readState()).toEqual(before);

      cleanup();
      vi.advanceTimersByTime(1001);
      renderWithCache(cache, { cacheKey: 'test', staleTime: 5000 });

      expect(readState().evaluated).not.toBe(before.evaluated);
    });

    it('keeps separate state per cacheKey', () => {
      renderWithCache(cache, { cacheKey: 'a' });
      selectLast1h();

      cleanup();
      renderWithCache(cache, { cacheKey: 'b', initFrom: 'now-12h' });

      expect(readState().raw).toBe('now-12h to now');
    });

    it('prefers the cached range over initFrom/initTo', () => {
      renderWithCache(cache, { cacheKey: 'test', initFrom: 'now-6h' });
      selectLast1h();

      cleanup();
      renderWithCache(cache, { cacheKey: 'test', initFrom: 'now-12h' });

      expect(readState().raw).toBe('now-1h to now');
    });
  });

  describe('refresh', () => {
    it('re-evaluates the range against the current time', () => {
      renderWithCache(cache);
      const before = readState();

      vi.advanceTimersByTime(60000);
      refresh();

      expect(readState().raw).toBe(before.raw);
      expect(readState().evaluated).not.toBe(before.evaluated);
    });

    it('re-evaluates a range that came from the cache', () => {
      renderWithCache(cache, { cacheKey: 'test', staleTime: Infinity });
      selectLast1h();
      cleanup();

      vi.advanceTimersByTime(1000);
      renderWithCache(cache, { cacheKey: 'test', staleTime: Infinity });
      const before = readState();

      vi.advanceTimersByTime(1000);
      refresh();

      expect(readState().raw).toBe('now-1h to now');
      expect(readState().evaluated).not.toBe(before.evaluated);
    });

    it('re-evaluates a range that came from the URL', () => {
      window.history.replaceState(null, '', '/?from=now-3h&to=now');
      renderWithUrl(cache);
      const before = readState();

      vi.advanceTimersByTime(60000);
      refresh();

      expect(readState().raw).toBe('now-3h to now');
      expect(readState().evaluated).not.toBe(before.evaluated);
    });

    it('re-evaluates on every refresh', () => {
      renderWithCache(cache);
      const first = readState();

      vi.advanceTimersByTime(1000);
      refresh();
      const second = readState();

      vi.advanceTimersByTime(1000);
      refresh();

      expect(second.evaluated).not.toBe(first.evaluated);
      expect(readState().evaluated).not.toBe(second.evaluated);
    });

    it('remembers the refreshed range across a remount', () => {
      renderWithCache(cache, { cacheKey: 'test' });
      vi.advanceTimersByTime(1000);
      refresh();
      const refreshed = readState();

      cleanup();
      vi.advanceTimersByTime(1000);
      renderWithCache(cache, { cacheKey: 'test' });

      expect(readState()).toEqual(refreshed);
    });
  });

  describe('url sync', () => {
    beforeEach(() => {
      window.history.replaceState(null, '', '/');
    });

    it('leaves the URL alone until the range changes', () => {
      renderWithUrl(cache);

      expect(queryParams()).toEqual({});
    });

    it('writes the raw range to the URL when it changes', () => {
      renderWithUrl(cache);
      selectLast1h();

      expect(queryParams()).toEqual({ from: 'now-1h', to: 'now' });
    });

    it('does not touch the URL without a UrlStateProvider', () => {
      renderWithCache(cache);
      selectLast1h();

      expect(queryParams()).toEqual({});
    });

    it('starts on the range in the URL instead of initFrom/initTo', () => {
      window.history.replaceState(null, '', '/?from=now-3h&to=now-1h');
      renderWithUrl(cache, { initFrom: 'now-6h' });

      expect(readState().raw).toBe('now-3h to now-1h');
    });

    it('fills the half the URL is missing from initFrom/initTo', () => {
      window.history.replaceState(null, '', '/?from=now-3h');
      renderWithUrl(cache, { initTo: 'now-30m' });

      expect(readState().raw).toBe('now-3h to now-30m');
    });

    it('ignores a range in the URL that does not parse', () => {
      window.history.replaceState(null, '', '/?from=nonsense&to=now');
      renderWithUrl(cache, { initFrom: 'now-12h' });

      expect(readState().raw).toBe('now-12h to now');
    });

    it('prefers the range in the URL over the cached one', () => {
      renderWithUrl(cache, { cacheKey: 'test' });
      selectLast1h();

      cleanup();
      window.history.replaceState(null, '', '/?from=now-12h&to=now');
      renderWithUrl(cache, { cacheKey: 'test' });

      expect(readState().raw).toBe('now-12h to now');
    });

    it('gives a nested provider its own numbered keys', () => {
      renderScenarioWithProps();
      selectLast1h('inner');

      expect(queryParams()).toEqual({ from2: 'now-1h', to2: 'now' });

      selectLast1h();

      expect(queryParams()).toEqual({
        from: 'now-1h',
        to: 'now',
        from2: 'now-1h',
        to2: 'now',
      });
    });

    it('starts a nested provider on the range its numbered keys hold', () => {
      renderScenarioWithProps('/?from=now-3h&to=now&from2=now-15m&to2=now');

      expect(readState().raw).toBe('now-3h to now');
      expect(readState('inner').raw).toBe('now-15m to now');
    });

    it('gives out the same keys under StrictMode', () => {
      render(
        <StrictMode>
          <BrowserRouter>
            <UrlStateProvider>
              <TimeRangeContextProvider>
                <ShowTimeRange />
                <TimeRangeContextProvider>
                  <ShowTimeRange name="inner" />
                </TimeRangeContextProvider>
              </TimeRangeContextProvider>
            </UrlStateProvider>
          </BrowserRouter>
        </StrictMode>,
      );
      selectLast1h('inner');

      expect(queryParams()).toEqual({ from2: 'now-1h', to2: 'now' });
    });

    it('hands the keys back when a provider unmounts', () => {
      renderScenarioWithProps();
      cleanup();
      renderScenarioWithProps();
      selectLast1h();

      expect(queryParams()).toEqual({ from: 'now-1h', to: 'now' });
    });

    it('adds a history entry for a range the user picked', () => {
      renderWithUrl(cache);
      const { length } = window.history;

      selectLast1h();

      expect(window.history.length).toBe(length + 1);
    });
  });

  describe('time zone', () => {
    beforeEach(() => {
      window.history.replaceState(null, '', '/');
    });

    it('defaults to the user time zone', () => {
      renderWithUrl(cache);

      expect(readTimeZone()).toBe('browser');
    });

    it('uses the timeZone prop without a time zone in the url', () => {
      renderWithUrl(cache, { timeZone: 'utc' });

      expect(readTimeZone()).toBe('utc');
    });

    it('should read the time zone from the url', () => {
      window.history.replaceState(null, '', '/?timezone=utc');
      renderWithUrl(cache);

      expect(readTimeZone()).toBe('utc');
    });

    it('prefers the time zone in the url over the timeZone prop', () => {
      window.history.replaceState(null, '', '/?timezone=utc');
      renderWithUrl(cache, { timeZone: 'Europe/Stockholm' });

      expect(readTimeZone()).toBe('utc');
    });

    it('should ignore an invalid time zone in the url', () => {
      window.history.replaceState(null, '', '/?timezone=nope');
      renderWithUrl(cache);

      expect(readTimeZone()).toBe('browser');
    });

    it('treats an empty time zone in the url as not set', () => {
      window.history.replaceState(null, '', '/?timezone=');
      renderWithUrl(cache, { timeZone: 'Europe/Stockholm' });

      expect(readTimeZone()).toBe('Europe/Stockholm');
    });

    it('leaves the time zone out of the url until it changes', () => {
      renderWithUrl(cache, { timeZone: 'utc' });
      selectLast1h();

      expect(queryParams()).toEqual({ from: 'now-1h', to: 'now' });
    });

    it('should write the time zone to the url', () => {
      renderWithUrl(cache);
      selectUtc();

      expect(queryParams().timezone).toBe('utc');
      expect(readTimeZone()).toBe('utc');
    });

    it('re-evaluates the range in the new time zone', () => {
      window.history.replaceState(null, '', '/?from=now/d&to=now/d');
      renderWithUrl(cache, { timeZone: 'Asia/Tokyo' });
      const before = readState();

      selectUtc();

      expect(readState().raw).toBe(before.raw);
      expect(readState().evaluated).not.toBe(before.evaluated);
    });

    it('changes the time zone without a UrlStateProvider', () => {
      renderWithCache(cache);
      selectUtc();

      expect(readTimeZone()).toBe('utc');
      expect(queryParams()).toEqual({});
    });

    it('gives a nested provider its own time zone key', () => {
      renderScenarioWithProps();
      selectUtc('inner');

      expect(queryParams()).toEqual({ timezone2: 'utc' });
      expect(readTimeZone('inner')).toBe('utc');
      expect(readTimeZone()).toBe('browser');
    });
  });

  describe('url subscription', () => {
    it('follows a range the rest of the app puts in the URL', () => {
      renderScenarioWithProps('/');

      expect(readState().raw).toBe('now-6h to now');

      goTo('?from=now-15m&to=now');

      expect(readState().raw).toBe('now-15m to now');
    });

    it('re-evaluates the range it follows to', () => {
      renderScenarioWithProps('/?from=now-15m&to=now');
      const before = readState();

      goTo('?from=now-2d');
      vi.advanceTimersByTime(60000);
      goTo('?from=now-15m&to=now');

      expect(readState().raw).toBe(before.raw);
      expect(readState().evaluated).not.toBe(before.evaluated);
    });

    it('keeps the half the URL drops', () => {
      renderScenarioWithProps('/?from=now-3h&to=now-1h');

      goTo('?from=now-2d');

      expect(readState().raw).toBe('now-2d to now-1h');
    });

    it('ignores a range the URL carries that does not parse', () => {
      renderScenarioWithProps('/?from=now-3h&to=now');

      goTo('?from=nonsense');

      expect(readState().raw).toBe('now-3h to now');
    });

    it('goes back to the range the previous history entry holds', () => {
      renderScenarioWithProps('/?from=now-3h&to=now');

      goTo('?from=now-2d');
      expect(readState().raw).toBe('now-2d to now');

      goBack();

      expect(readState().raw).toBe('now-3h to now');
    });
  });
});

describe('nested TimeRangeContextProvider', () => {
  function ShowZone({ name }: { name: string }) {
    const { from, to, timeZone, parent } = useTimeRange();

    return (
      <span data-testid={name}>
        {`${from} to ${to} in ${timeZone}, parent ${parent ? `${parent.from} to ${parent.to}` : 'none'}`}
      </span>
    );
  }

  function renderNested(
    inner: Partial<TimeRangeContextProviderProps> = {},
    cache = new MemoryCache(),
  ) {
    return render(
      <CacheProvider cache={cache}>
        <TimeRangeContextProvider timeZone="utc">
          <ShowZone name="outer" />
          <TimeRangeContextProvider initFrom="now-2d" {...inner}>
            <ShowZone name="inner" />
          </TimeRangeContextProvider>
        </TimeRangeContextProvider>
      </CacheProvider>,
    );
  }

  const text = (name: string) => screen.getByTestId(name).textContent;

  afterEach(() => {
    cleanup();
  });

  it('evaluates its range in the time zone of the provider above', () => {
    renderNested();

    expect(text('inner')).toContain('in utc');
  });

  it('keeps a time zone of its own', () => {
    renderNested({ timeZone: 'Europe/Stockholm' });

    expect(text('inner')).toContain('in Europe/Stockholm');
  });

  it('starts on its own initFrom without a cacheKey, not the outer cached range', () => {
    renderNested();

    expect(text('inner')).toContain('now-2d to now');
    expect(text('outer')).toContain('now-6h to now');
  });

  it('remembers its range under a cacheKey of its own', () => {
    const cache = new MemoryCache();
    cache.set('nested', {
      from: 'now-7d',
      to: 'now',
      value: null,
      refreshCounter: 0,
      timeZone: 'other',
    });

    renderNested({ cacheKey: 'nested' }, cache);

    expect(text('inner')).toContain('now-7d to now');
  });

  it('carries the state of the provider above as its parent', () => {
    renderNested();

    expect(text('inner')).toContain('parent now-6h to now');
    expect(text('outer')).toContain('parent none');
  });

  it('chains parents through every level', () => {
    function ShowGrandparent() {
      const { parent } = useTimeRange();
      const grandparent = parent?.parent;

      return (
        <span data-testid="grandparent">
          {grandparent ? `${grandparent.from} to ${grandparent.to}` : 'none'}
        </span>
      );
    }

    render(
      <TimeRangeContextProvider initFrom="now-6h">
        <TimeRangeContextProvider initFrom="now-2d">
          <TimeRangeContextProvider initFrom="now-7d">
            <ShowGrandparent />
          </TimeRangeContextProvider>
        </TimeRangeContextProvider>
      </TimeRangeContextProvider>,
    );

    expect(text('grandparent')).toBe('now-6h to now');
  });

  it('keeps its evaluated range when the range above changes', () => {
    vi.useFakeTimers();

    try {
      render(
        <CacheProvider cache={new MemoryCache()}>
          <TimeRangeContextProvider>
            <ShowTimeRange />
            <TimeRangeContextProvider initFrom="now-2d">
              <ShowTimeRange name="inner" />
            </TimeRangeContextProvider>
          </TimeRangeContextProvider>
        </CacheProvider>,
      );
      const before = readState('inner').evaluated;

      // A re-evaluated "now" would move once time has passed
      vi.advanceTimersByTime(60_000);
      selectLast1h();

      expect(readState().raw).toBe('now-1h to now');
      expect(readState('inner').evaluated).toBe(before);
    } finally {
      vi.useRealTimers();
    }
  });
});
