import { from, map, mergeMap, type Observable, of } from 'rxjs';
import {
  type AnnotationEvent,
  type AnnotationQuery,
  CoreApp,
  type DataQueryError,
  type DataQueryRequest,
  type DataSourceApi,
  DataTopic,
  LoadingState,
  rangeUtil,
  type ScopedVars,
  type TimeRange,
} from '@grafana/data';
import { getRunRequest, getTemplateSrv } from '@grafana/runtime';

import type { AdHocFilterWithLabels } from '../filters/filterModel';
import {
  shouldUseLegacyRunner,
  standardAnnotationSupport,
} from './standardAnnotationSupport';

export interface AnnotationQueryResults {
  state: LoadingState;
  events: AnnotationEvent[];
  /** Errors the data source reported in its response. */
  errors?: DataQueryError[];
}

export interface ExecuteAnnotationQueryOptions {
  datasource: DataSourceApi;
  query: AnnotationQuery;
  timeRange: TimeRange;
  timeZone: string;
  requestId: string;
  filters?: AdHocFilterWithLabels[];
}

/**
 * Runs an annotation query against its data source and returns the events it
 * found. Ported from grafana/scenes `standardAnnotationQuery.ts`.
 */
export function executeAnnotationQuery({
  datasource,
  query,
  timeRange,
  timeZone,
  requestId,
  filters,
}: ExecuteAnnotationQueryOptions): Observable<AnnotationQueryResults> {
  if (datasource.annotationQuery && shouldUseLegacyRunner(datasource)) {
    return from(
      datasource.annotationQuery({
        range: timeRange,
        rangeRaw: timeRange.raw,
        annotation: query,
        dashboard: {
          getVariables: getTemplateSrv().getVariables,
        },
      }),
    ).pipe(map((events) => ({ state: LoadingState.Done, events })));
  }

  // The data source's own annotation support overrides the standard one.
  const processor = {
    ...standardAnnotationSupport,
    ...datasource.annotations,
  };

  const annotationWithDefaults = {
    ...processor.getDefaultQuery?.(),
    ...query,
  };

  // Migrates queries the data source stored in an older shape.
  const annotation = processor.prepareAnnotation!(annotationWithDefaults);
  if (!annotation) {
    return of({ state: LoadingState.Done, events: [] });
  }

  const processedQuery = processor.prepareQuery!(annotation);
  if (!processedQuery) {
    return of({ state: LoadingState.Done, events: [] });
  }

  // No more points than pixels
  const maxDataPoints =
    window.innerWidth ||
    document.documentElement.clientWidth ||
    document.body.clientWidth;

  const interval = rangeUtil.calculateInterval(
    timeRange,
    maxDataPoints,
    datasource.interval,
  );

  const scopedVars: ScopedVars = {
    __interval: { text: interval.interval, value: interval.interval },
    __interval_ms: {
      text: interval.intervalMs.toString(),
      value: interval.intervalMs,
    },
    __annotation: { text: annotation.name, value: annotation },
  };

  const request: DataQueryRequest = {
    startTime: Date.now(),
    requestId,
    range: timeRange,
    rangeRaw: timeRange.raw,
    maxDataPoints,
    scopedVars,
    ...interval,
    app: CoreApp.Dashboard,
    timezone: timeZone,
    targets: [{ ...processedQuery, refId: 'Anno' }],
    filters,
  };

  return getRunRequest()(datasource, request).pipe(
    mergeMap((panelData) => {
      // Some data sources return the frames in the annotations topic already.
      const data = panelData?.series.length
        ? panelData.series
        : panelData.annotations;

      if (!data?.length) {
        return of({
          state: panelData.state,
          events: [],
          errors: panelData.errors,
        });
      }

      for (const frame of data) {
        if (!frame.meta?.dataTopic) {
          frame.meta = { ...frame.meta, dataTopic: DataTopic.Annotations };
        }
      }

      return processor.processEvents!(annotation, data).pipe(
        map((events) => ({
          state: panelData.state,
          events: events ?? [],
          errors: panelData.errors,
        })),
      );
    }),
  );
}
