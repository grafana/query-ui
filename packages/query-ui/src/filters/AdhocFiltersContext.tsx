import React, {
  createContext,
  useCallback,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  DataSourceApi,
  DataSourceGetTagKeysOptions,
  DataSourceGetTagValuesOptions,
  GetTagResponse,
  MetricFindValue,
} from '@grafana/data';
import type { DataSourceRef } from '@grafana/schema';

import { useUrlState } from '../url/UrlStateContext';
import type { AdHocFilterWithLabels } from './filterModel';
import { deserializeFilters, serializeFilters } from './filtersUrl';

export interface TagKeysProviderInput {
  datasource: DataSourceApi;
  /** What the editor would pass to `datasource.getTagKeys`. */
  options: DataSourceGetTagKeysOptions;
}

export interface TagValuesProviderInput {
  datasource: DataSourceApi;
  /** What the editor would pass to `datasource.getTagValues`. */
  options: DataSourceGetTagValuesOptions;
}

/** What a tag keys or values provider returns, like the data source methods. */
export type TagProviderResult = GetTagResponse | MetricFindValue[];

/** Replaces `datasource.getTagKeys` for the editor's key list. */
export type TagKeysProvider = (
  input: TagKeysProviderInput,
) => Promise<TagProviderResult>;

/** Replaces `datasource.getTagValues` for the editor's value list. */
export type TagValuesProvider = (
  input: TagValuesProviderInput,
) => Promise<TagProviderResult>;

export interface AdhocFiltersContextState {
  filters: AdHocFilterWithLabels[];
  /** Data source to query for tag keys/values, and to apply the filters against. */
  datasource?: DataSourceRef | null;
  /**
   * Filters that always apply when looking up tag keys and values. They are
   * appended to the user's filters in `getTagKeys` and `getTagValues` calls but
   * never shown, edited, or removed through the UI.
   */
  baseFilters?: AdHocFilterWithLabels[];
  /**
   * Identifies this provider. Custom tag providers put it in their query keys
   * so providers sharing a `QueryClient` don't share each other's results.
   */
  providerId?: string;
  /** Called instead of `datasource.getTagKeys` when set. */
  getTagKeys?: TagKeysProvider;
  /** Called instead of `datasource.getTagValues` when set. */
  getTagValues?: TagValuesProvider;
  /**
   * `auto` sends the filters with every data query below the provider.
   * `manual` sends none: the queries put the filters in themselves. Missing
   * means `auto`.
   */
  applyMode?: AdhocFiltersApplyMode;
  onAddFilter(filter: AdHocFilterWithLabels): void;
  onUpdateFilter(
    filter: AdHocFilterWithLabels,
    update: Partial<AdHocFilterWithLabels>,
  ): void;
  onRemoveFilter(filter: AdHocFilterWithLabels): void;
}

/** How the filters reach the data queries below the provider. */
export type AdhocFiltersApplyMode = 'auto' | 'manual';

export const AdhocFiltersContext =
  createContext<AdhocFiltersContextState | null>(null);

export interface AdhocFiltersProviderProps {
  datasource?: DataSourceRef | null;
  initialFilters?: AdHocFilterWithLabels[];
  baseFilters?: AdHocFilterWithLabels[];
  /**
   * The query-string key the filters sync to, with the namespace of any
   * `UrlStateProvider` above in front. Read once, on mount. Defaults to
   * `var-filters`.
   */
  urlKey?: string;
  /**
   * Replaces `datasource.getTagKeys` for the editor's key list, for example to
   * cut a long list short. It gets the data source and the options the editor
   * would pass to it, and may return `MetricFindValue[]` or `GetTagResponse`.
   *
   * Results are cached by the request options and this provider, not by this
   * function, so a new function doesn't re-fetch. Don't depend on values that change; read them
   * from a ref instead, or change another prop (like the filters) to re-fetch.
   */
  getTagKeys?: TagKeysProvider;
  /**
   * Replaces `datasource.getTagValues` for the editor's value list, for example
   * to unwrap a quoted key. It gets the data source and the options the editor
   * would pass to it, and may return `MetricFindValue[]` or `GetTagResponse`.
   *
   * Results are cached the same way as for `getTagKeys`.
   */
  getTagValues?: TagValuesProvider;
  /**
   * `auto` sends the filters with every data query below, and the data source
   * adds them to the query. `manual` sends nothing: put the filters in the
   * query yourself, for example with `AdhocFiltersVariable` and `${filters}`.
   * Defaults to `auto`.
   */
  applyMode?: AdhocFiltersApplyMode;
  children: React.ReactNode;
}

/** The query-string key the filters sync to when none is given. */
const defaultUrlKey = 'var-filters';

/**
 * Whether `a` and `b` are the same url value: both missing, or both lists with
 * the same entries.
 */
function sameUrlValue(
  a: readonly string[] | undefined,
  b: readonly string[] | undefined,
): boolean {
  if (a === undefined || b === undefined) {
    return a === b;
  }

  return a.length === b.length && a.every((item, index) => item === b[index]);
}

/**
 * Holds the filters for the subtree below it.
 *
 * With a `UrlStateProvider` mounted above, the filters sync to the `urlKey`
 * query parameter: filters in the URL are what the provider mounts on (they
 * replace `initialFilters`), changing the filters adds a history entry, and
 * going back to an earlier entry restores its filters. Two providers with the
 * same `urlKey` share it: give a nested one a `urlKey` of its own, or wrap it in
 * a `UrlStateProvider` with a `namespace`, so it never overwrites the outer one.
 *
 * Each filter is a parameter of its own, like Grafana Scenes writes them:
 * `?var-filters=env|=|prod&var-filters=region|!=|eu`. A label follows its key
 * or value after a comma. Filters that are not complete, and the `meta` of a
 * filter, stay out of the URL.
 */
export function AdhocFiltersProvider({
  datasource,
  initialFilters,
  baseFilters,
  urlKey = defaultUrlKey,
  getTagKeys,
  getTagValues,
  applyMode = 'auto',
  children,
}: AdhocFiltersProviderProps) {
  // Read once, like the keys `useUrlState` syncs.
  const [claimedUrlKey] = useState(urlKey);
  const [urlState, updateUrlState] = useUrlState<
    Record<string, string[] | undefined>
  >([claimedUrlKey], { multiValueKeys: [claimedUrlKey] });
  const urlValue = urlState[claimedUrlKey];

  // The filters the provider mounted with, which the URL falls back to when it
  // holds none. Read once, like the other initial values.
  const [defaultFilters] = useState<AdHocFilterWithLabels[]>(
    () => initialFilters ?? [],
  );

  // Filters in the URL win over the ones the provider was given.
  const [filters, setFilters] = useState<AdHocFilterWithLabels[]>(() =>
    urlValue === undefined ? defaultFilters : deserializeFilters(urlValue),
  );

  // The filters as the last change left them, for changes that land in the same
  // tick before the next render.
  const latest = useRef(filters);

  useLayoutEffect(() => {
    latest.current = filters;
  }, [filters]);

  // The url value for `next`. An empty list is written as one empty value when
  // the defaults have filters, so that clearing them survives a reload.
  const toUrlValue = useCallback(
    (next: AdHocFilterWithLabels[]): string[] | undefined => {
      const serialized = serializeFilters(next);

      if (serialized.length > 0) {
        return serialized;
      }

      return defaultFilters.length === 0 ? undefined : [''];
    },
    [defaultFilters],
  );

  // Pick up a change to the URL made from outside, like the back button. It is
  // set while rendering, so that the new filters never show up a render late.
  const [syncedUrlValue, setSyncedUrlValue] = useState(urlValue);

  if (!sameUrlValue(urlValue, syncedUrlValue)) {
    setSyncedUrlValue(urlValue);

    if (!sameUrlValue(urlValue, toUrlValue(filters))) {
      // A parameter that is gone puts the filters back to where they started
      setFilters(
        urlValue === undefined ? defaultFilters : deserializeFilters(urlValue),
      );
    }
  }

  const commit = useCallback(
    (next: AdHocFilterWithLabels[]) => {
      latest.current = next;
      setFilters(next);
      updateUrlState({ [claimedUrlKey]: toUrlValue(next) });
    },
    [claimedUrlKey, toUrlValue, updateUrlState],
  );

  const onAddFilter = useCallback(
    (filter: AdHocFilterWithLabels) => {
      commit([...latest.current, filter]);
    },
    [commit],
  );

  const onUpdateFilter = useCallback(
    (filter: AdHocFilterWithLabels, update: Partial<AdHocFilterWithLabels>) => {
      commit(
        latest.current.map((f) => (f === filter ? { ...f, ...update } : f)),
      );
    },
    [commit],
  );

  const onRemoveFilter = useCallback(
    (filter: AdHocFilterWithLabels) => {
      commit(latest.current.filter((f) => f !== filter));
    },
    [commit],
  );

  const providerId = useId();

  const value = useMemo<AdhocFiltersContextState>(
    () => ({
      providerId,
      filters,
      datasource,
      baseFilters,
      getTagKeys,
      getTagValues,
      applyMode,
      onAddFilter,
      onUpdateFilter,
      onRemoveFilter,
    }),
    [
      providerId,
      filters,
      datasource,
      baseFilters,
      getTagKeys,
      getTagValues,
      applyMode,
      onAddFilter,
      onUpdateFilter,
      onRemoveFilter,
    ],
  );

  return (
    <AdhocFiltersContext.Provider value={value}>
      {children}
    </AdhocFiltersContext.Provider>
  );
}
