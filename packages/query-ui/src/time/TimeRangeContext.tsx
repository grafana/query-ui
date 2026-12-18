import { createContext, useCallback, useContext, useState } from 'react';
import React from 'react';
import { type DateTime, getTimeZone, type TimeRange } from '@grafana/data';
import type { TimeZone } from '@grafana/schema';

import { useCache } from '../caching/CacheContext';
import { useUrlState } from '../url/UrlStateContext';
import { evaluateTimeRange, getValidTimeZone, isValid } from './utils';

export interface TimeRangeContextState {
  from: string;
  to: string;
  value: TimeRange;
  timeZone: string;
  refreshCounter: number;
  onChangeTimeRange(timeRange: TimeRange): void;
  /** Changes the time zone, and syncs it to the `timezone` URL key. */
  onChangeTimeZone(timeZone: TimeZone): void;
  onRefresh(): void;
  /**
   * The state of the provider above this one, which has its own `parent` in
   * turn. Unset on the top provider. A nested range reads and sets the range
   * around it through it, the way `TimeNavigatorPanel` sets the range it
   * selects.
   */
  parent?: TimeRangeContextState;
}

/** The part of the state that a `cacheKey` remembers across an unmount. */
interface CachedTimeRangeState {
  from: string;
  to: string;
  value: TimeRange;
  timeZone: string;
  /** The refresh the `value` was evaluated at. */
  refreshCounter: number;
}

export const TimeRangeContext = createContext<
  TimeRangeContextState | undefined
>(undefined);

/** How long a cached time range stays usable when no staleTime is given. */
const defaultStaleTime = 30000;

/** The range a provider falls back to, and what an unparsable prop lands on. */
const defaultFrom = 'now-6h';
const defaultTo = 'now';

/** The raw range and the time zone as the query string carries them. */
interface TimeRangeUrlState {
  from?: string;
  to?: string;
  timezone?: string;
}

/**
 * The query-string keys the range and time zone sync to, with the namespace of
 * any `UrlStateProvider` above in front.
 */
const urlKeys = ['from', 'to', 'timezone'] as const;

export interface TimeRangeContextProviderProps {
  initFrom?: string;
  initTo?: string;
  /**
   * The time zone the range is evaluated in. A time zone in the `timezone` URL
   * key wins over this prop. Defaults to the time zone of the provider above,
   * so a nested range follows the page's, and to the user's time zone when
   * there is none.
   */
  timeZone?: TimeZone;
  /**
   * Remembers the current time range under this key, so remounting the provider
   * restores the range the user was on instead of evaluating `initFrom`/`initTo`
   * again. A cached range wins over `initFrom`/`initTo`. The key is read once, on
   * mount; changing it later stores the range under the new key without re-reading.
   *
   * Defaults to `root`. A provider nested inside another one has no default: it
   * caches nothing without a key of its own, so it never picks up the outer
   * range from the cache.
   *
   * The range is kept in the closest cache from `CacheContext`, or in a shared
   * default cache when no `CacheProvider` is mounted above.
   */
  cacheKey?: string;
  /**
   * How long a cached time range stays usable, in milliseconds, counted from the
   * last change to it. Defaults to 30 seconds; pass `Infinity` to remember the
   * range for as long as the cache lives. Ignored without a `cacheKey`.
   */
  staleTime?: number;
  children: React.ReactNode;
}

/**
 * Holds the time range for the subtree below it.
 *
 * With a `UrlStateProvider` mounted above, the raw range syncs to the `from`
 * and `to` query parameters, and the time zone to `timezone`: a range in the URL is what the provider mounts on,
 * changing the range adds a history entry for the new one, and going back to an
 * earlier entry moves the range with it. A nested provider syncs to the same
 * keys as the outer one: wrap it in a `UrlStateProvider` with a `namespace`,
 * such as `navigator-from`/`navigator-to`, so an inner range never overwrites
 * the outer one.
 */
export function TimeRangeContextProvider(props: TimeRangeContextProviderProps) {
  const parent = useContext(TimeRangeContext);
  const state = useTimeRangeState(props, parent);

  return (
    <TimeRangeContext.Provider value={state}>
      {props.children}
    </TimeRangeContext.Provider>
  );
}

function useTimeRangeState(
  {
    initFrom = defaultFrom,
    initTo = defaultTo,
    timeZone,
    cacheKey: cacheKeyProp,
    staleTime = defaultStaleTime,
  }: TimeRangeContextProviderProps,
  parent: TimeRangeContextState | undefined,
): TimeRangeContextState {
  const cacheKey = cacheKeyProp ?? (parent ? undefined : 'root');
  const cache = useCache();
  // Starts from the counter the cached range was evaluated at, so a remount
  // restores that range instead of mistaking it for one a refresh has outdated.
  const [refreshCounter, setRefreshCounter] = useState<number>(() =>
    cacheKey
      ? (cache.get<CachedTimeRangeState>(cacheKey)?.refreshCounter ?? 0)
      : 0,
  );

  const [urlState, updateUrlState] = useUrlState<TimeRangeUrlState>(urlKeys);
  const validTimeZone =
    validZone(urlState.timezone) ||
    getValidTimeZone(timeZone) ||
    parent?.timeZone ||
    getTimeZone();

  const onChangeTimeRange = useCallback(
    (timeRange: TimeRange) => {
      const from = rawToString(timeRange.raw.from);
      const to = rawToString(timeRange.raw.to);

      updateUrlState({ from, to });
    },
    [updateUrlState],
  );

  const onChangeTimeZone = useCallback(
    (tz: TimeZone) => updateUrlState({ timezone: tz }),
    [updateUrlState],
  );

  const onRefresh = useCallback(() => {
    setRefreshCounter((value) => value + 1);
  }, []);

  const own = React.useMemo(() => {
    const cached = cacheKey
      ? cache.get<CachedTimeRangeState>(cacheKey)
      : undefined;
    const prevFrom = cached?.from ?? initFrom;
    const prevTo = cached?.to ?? initTo;

    // A refresh or a new time zone outdates the cached value: the range has to
    // be evaluated again.
    if (
      cached &&
      cached.refreshCounter === refreshCounter &&
      cached.timeZone === validTimeZone &&
      shouldUseCachedState(cached, urlState)
    ) {
      return { onChangeTimeRange, onChangeTimeZone, onRefresh, ...cached };
    }

    const from = validRaw(urlState.from) ?? prevFrom;
    const to = validRaw(urlState.to) ?? prevTo;

    const value = evaluateTimeRange(
      from,
      to,
      validTimeZone,
      undefined,
      undefined,
      undefined,
    );

    if (cacheKey) {
      cache.set<CachedTimeRangeState>(
        cacheKey,
        { from, to, value, refreshCounter, timeZone: validTimeZone },
        staleTime,
      );
    }

    return {
      value,
      from,
      to,
      refreshCounter,
      onChangeTimeRange,
      onChangeTimeZone,
      onRefresh,
      timeZone: validTimeZone,
    };
  }, [
    cache,
    cacheKey,
    initFrom,
    initTo,
    staleTime,
    refreshCounter,
    urlState,
    validTimeZone,
    onChangeTimeRange,
    onChangeTimeZone,
    onRefresh,
  ]);

  // Attached apart from the range, so a change to the parent doesn't evaluate
  // this range again, which would move a range relative to now.
  return React.useMemo(
    () => (parent ? { ...own, parent } : own),
    [own, parent],
  );
}

/** Keeps a raw range that parses, and drops one that does not. */
function validRaw(value: string | undefined): string | undefined {
  return value && isValid(value) ? value : undefined;
}

/**
 * Keeps a time zone that exists, and drops one that does not. An empty string
 * counts as not set, the way Scenes reads an empty `timezone` in the URL;
 * `getValidTimeZone` would turn it into the user's boot zone instead.
 */
function validZone(value: string | undefined): string | undefined {
  return value ? getValidTimeZone(value) : undefined;
}

/** The raw bound as the query string and the cache carry it. */
function rawToString(bound: DateTime | string): string {
  return typeof bound === 'string' ? bound : bound.toISOString();
}

function shouldUseCachedState(
  cached: CachedTimeRangeState,
  urlState: TimeRangeUrlState,
) {
  if (!urlState.from) {
    return true;
  }

  return cached.from === urlState.from && cached.to === urlState.to;
}
