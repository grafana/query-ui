import { isString } from 'lodash';
import {
  from,
  map,
  mergeMap,
  type Observable,
  of,
  type OperatorFunction,
} from 'rxjs';
import {
  type AnnotationEvent,
  AnnotationEventFieldSource,
  type AnnotationEventMappings,
  type AnnotationQuery,
  type AnnotationSupport,
  type DataFrame,
  type DataSourceApi,
  type DataTransformContext,
  type DataTransformerInfo,
  type Field,
  FieldType,
  getFieldDisplayName,
  standardTransformersRegistry,
  type TransformerRegistryItem,
} from '@grafana/data';
import { config } from '@grafana/runtime';

/**
 * The annotation support a data source gets when it defines none of its own.
 * Ported from grafana/scenes `standardAnnotationsSupport.ts`.
 */
export const standardAnnotationSupport: AnnotationSupport = {
  /** Assumes the stored value is the standard model. */
  prepareAnnotation: (json: AnnotationQuery) => {
    if (isString(json?.query)) {
      const { query, ...rest } = json;
      return {
        ...rest,
        target: {
          refId: 'annotation_query',
          query,
        },
        mappings: {},
      };
    }

    return json;
  },

  /** Returns the target of the annotation as is. */
  prepareQuery: (anno: AnnotationQuery) => anno.target,

  /** Turns the frames into annotation events by the annotation's field mappings. */
  processEvents: (anno: AnnotationQuery, data: DataFrame[]) => {
    return getAnnotationsFromData(data, anno.mappings);
  },
};

// Prometheus, Loki and the others in this list have annotation support, but
// their editors still build queries for the legacy `annotationQuery` method.
const legacyRunner = [
  'prometheus',
  'loki',
  'elasticsearch',
  'grafana-opensearch-datasource', // external
];

/** Whether the data source runs annotations through its legacy `annotationQuery` method. */
export function shouldUseLegacyRunner(datasource: DataSourceApi): boolean {
  const { type } = datasource;
  return !datasource.annotations || legacyRunner.includes(type);
}

/** Flattens all frames into a single frame with the merge transformer. */
function singleFrameFromPanelData(): OperatorFunction<
  DataFrame[],
  DataFrame | undefined
> {
  return (source) =>
    source.pipe(
      mergeMap((data) => {
        if (!data?.length) {
          return of(undefined);
        }

        if (data.length === 1) {
          return of(data[0]);
        }

        const ctx: DataTransformContext = {
          interpolate: (v: string) => v,
        };

        return from(
          resolveTransformer(standardTransformersRegistry.get('merge')),
        ).pipe(
          mergeMap((transformer) =>
            of(data).pipe(
              transformer.operator({}, ctx),
              map((d) => d[0]),
            ),
          ),
        );
      }),
    );
}

/**
 * Grafana 13.1 made registry items resolve their transformer lazily, while
 * older hosts still hold it inline.
 */
function resolveTransformer(
  item: TransformerRegistryItem,
): Promise<DataTransformerInfo> {
  const transformation: unknown = item.transformation;

  if (typeof transformation === 'function') {
    return transformation();
  }

  return Promise.resolve(transformation as DataTransformerInfo);
}

interface AnnotationEventFieldSetter {
  key: keyof AnnotationEvent;
  field?: Field;
  text?: string;
  /** For tags: the separator to split the value on. */
  split?: string;
}

interface AnnotationFieldInfo {
  key: keyof AnnotationEvent;
  split?: string;
  field?: (frame: DataFrame) => Field | undefined;
}

const annotationEventNames: AnnotationFieldInfo[] = [
  {
    key: 'time',
    field: (frame: DataFrame) =>
      frame.fields.find((f) => f.type === FieldType.time),
  },
  { key: 'timeEnd' },
  { key: 'title' },
  {
    key: 'text',
    field: (frame: DataFrame) =>
      frame.fields.find((f) => f.type === FieldType.string),
  },
  { key: 'tags', split: ',' },
  { key: 'id' },
];

const publicDashboardEventNames: AnnotationFieldInfo[] = [
  { key: 'color' },
  { key: 'isRegion' },
  { key: 'source' },
];

// Alert events go through the same pipeline as annotations, and carry fields
// that annotations in general don't expose.
function getEventFields(): AnnotationFieldInfo[] {
  return [
    ...(config.publicDashboardAccessToken ? publicDashboardEventNames : []),
    ...annotationEventNames,
    { key: 'userId' },
    { key: 'login' },
    { key: 'email' },
    { key: 'prevState' as keyof AnnotationEvent },
    { key: 'newState' },
    { key: 'data' as keyof AnnotationEvent },
    { key: 'panelId' },
    { key: 'alertId' },
    { key: 'dashboardId' },
    { key: 'dashboardUID' },
  ];
}

/** Reads annotation events from the frames, one event per row. */
export function getAnnotationsFromData(
  data: DataFrame[],
  options: AnnotationEventMappings = {},
): Observable<AnnotationEvent[]> {
  return of(data).pipe(
    singleFrameFromPanelData(),
    map((frame) => {
      if (!frame?.length) {
        return [];
      }

      let hasTime = false;
      let hasText = false;
      const byName: Record<string, Field> = {};

      for (const f of frame.fields) {
        const name = getFieldDisplayName(f, frame);
        byName[name.toLowerCase()] = f;
      }

      const fields: AnnotationEventFieldSetter[] = [];

      for (const evts of getEventFields()) {
        const opt = options[evts.key] || {};

        if (opt.source === AnnotationEventFieldSource.Skip) {
          continue;
        }

        const setter: AnnotationEventFieldSetter = {
          key: evts.key,
          split: evts.split,
        };

        if (opt.source === AnnotationEventFieldSource.Text) {
          setter.text = opt.value;
        } else {
          const lower = (opt.value || evts.key).toLowerCase();
          setter.field = byName[lower];

          if (!setter.field && evts.field) {
            setter.field = evts.field(frame);
          }
        }

        if (setter.field || setter.text) {
          fields.push(setter);
          if (setter.key === 'time') {
            hasTime = true;
          } else if (setter.key === 'text') {
            hasText = true;
          }
        }
      }

      if (!hasTime || !hasText) {
        console.error(
          'Cannot process annotation fields. No time or text present.',
        );
        return [];
      }

      const events: AnnotationEvent[] = [];

      for (let i = 0; i < frame.length; i++) {
        const anno: Record<string, unknown> = {
          type: 'default',
          color: 'red',
        };

        for (const f of fields) {
          let v: unknown = undefined;

          if (f.text) {
            v = f.text;
          } else if (f.field) {
            v = f.field.values[i];
          }

          if (v !== null && v !== undefined) {
            if (f.split && typeof v === 'string') {
              v = v.split(',');
            }
            anno[f.key] = v;
          }
        }

        events.push(anno as AnnotationEvent);
      }

      return events;
    }),
  );
}
