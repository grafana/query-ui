import {
  hashKey,
  keepPreviousData,
  useQuery,
  type UseQueryResult,
} from '@tanstack/react-query';
import { useContext, useMemo } from 'react';
import { fromEvent, lastValueFrom, map, takeUntil } from 'rxjs';
import {
  type AnnotationQuery,
  LoadingState,
  type PanelData,
} from '@grafana/data';
import { getDataSourceInstance } from '@grafana/plugin-compat/datasources';

import { executeAnnotationQuery } from '../annotations/executeAnnotationQuery';
import { annotationEventsToDataFrame } from '../annotations/utils';
import { AdhocFiltersContext } from '../filters/AdhocFiltersContext';
import { useTimeRange } from './useTimeRange';

export interface AnnotationQueryOptions {
  /**
   * The annotation query, the same model a dashboard stores. Set
   * `iconColor` for the color of its annotations and `name` for their type.
   */
  query: AnnotationQuery;
  /**
   * Turns the query off. A disabled query returns no data, so the annotations
   * it found disappear from the panels it was applied to. Defaults to
   * `query.enable`, and to true when that is not set.
   */
  enabled?: boolean;
  staleTime?: number;
}

/**
 * First element of every annotation query key. Use it to select all annotation
 * queries, for example `queryClient.invalidateQueries({ queryKey: [annotationQueryKey] })`.
 */
export const annotationQueryKey = 'annotations';

/**
 * Runs an annotation query for the current time range and returns its events
 * as one data frame in `data.annotations`. Apply the result to a panel's data
 * with `applyAnnotations`.
 *
 * Panels that run the same annotation query share one request, so a query that
 * applies to the whole page can be called in each panel instead of passed down.
 *
 * Ported from the `AnnotationsDataLayer` of grafana/scenes.
 */
export function useAnnotationQuery(
  options: AnnotationQueryOptions,
): UseQueryResult<PanelData, Error> {
  const { query } = options;
  const timeRangeCtx = useTimeRange();
  const adhocFiltersCtx = useContext(AdhocFiltersContext);
  const timeRange = timeRangeCtx.value;
  const timeZone = timeRangeCtx.timeZone;
  const filters = adhocFiltersCtx?.filters;
  const enabled = options.enabled ?? query.enable ?? true;

  const dsRef = query.datasource ?? undefined;
  const dsQuery = useQuery({
    queryKey: ['ds', dsRef],
    queryFn: () => getDataSourceInstance(dsRef),
    staleTime: Infinity,
    enabled,
  });

  const timeRangeKey = `${timeRange.from.valueOf()}-${timeRange.to.valueOf()}`;
  const queryKey = [annotationQueryKey, query, timeRangeKey, timeZone, filters];
  const requestId = hashKey(queryKey);
  const isEnabled = enabled && dsQuery.data != null;

  const result = useQuery<PanelData, Error>({
    enabled: isEnabled,
    staleTime: options.staleTime ?? 30000,
    queryKey,
    // Keep showing the previous annotations until a new time range has its own.
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      try {
        const stream = executeAnnotationQuery({
          datasource: dsQuery.data!,
          query,
          timeRange,
          timeZone,
          requestId,
          filters,
        }).pipe(
          map((results): PanelData => ({
            state: results.state,
            series: [],
            annotations: [annotationEventsToDataFrame(query, results.events)],
            timeRange,
            errors: results.errors,
          })),
          // Unsubscribing on abort cancels the data source request.
          takeUntil(fromEvent(signal, 'abort')),
        );

        return await lastValueFrom(stream);
      } catch (err) {
        if (signal.aborted) {
          throw err;
        }

        console.error('Annotation query error', err);

        return {
          state: LoadingState.Error,
          series: [],
          annotations: [],
          timeRange,
          errors: [{ message: getMessageFromError(err) }],
        };
      }
    },
  });

  const { data, isFetching } = result;

  const dataWithState = useMemo(() => {
    if (!enabled || !data) {
      return undefined;
    }

    // Mark the previous annotations as loading while the new ones arrive.
    if (isFetching && data.state !== LoadingState.Loading) {
      return { ...data, state: LoadingState.Loading };
    }

    return data;
  }, [data, enabled, isFetching]);

  if (dataWithState === data) {
    return result;
  }

  return { ...result, data: dataWithState } as UseQueryResult<PanelData, Error>;
}

function getMessageFromError(err: unknown): string {
  if (err instanceof Error) {
    return err.message;
  }

  if (typeof err === 'object' && err !== null) {
    const { message, data } = err as {
      message?: unknown;
      data?: { message?: unknown };
    };

    if (typeof data?.message === 'string') {
      return data.message;
    }

    if (typeof message === 'string') {
      return message;
    }
  }

  return 'Annotation query failed';
}
