import { cloneDeep, groupBy, partition } from 'lodash';
import {
  type AnnotationEvent,
  type AnnotationQuery,
  arrayToDataFrame,
  type DataFrame,
  DataTopic,
} from '@grafana/data';
import { config } from '@grafana/runtime';

/** The colors alert state changes get, by the new state. */
const alertStateColors: Record<string, string> = {
  pending: 'yellow',
  alerting: 'red',
  ok: 'green',
  normal: 'green', // ngalert says "normal" instead of "ok"
  no_data: 'gray',
  nodata: 'gray', // ngalert
};

/**
 * Stamps each event with the annotation that produced it: its color, its name
 * as the event type, and whether the event spans a region.
 */
export function postProcessQueryResult(
  annotation: AnnotationQuery,
  results: AnnotationEvent[],
): AnnotationEvent[] {
  if (annotation.snapshotData) {
    annotation = cloneDeep(annotation);
    delete annotation.snapshotData;
  }

  const color = config.theme2.visualization.getColorByName(
    annotation.iconColor,
  );

  return results.map((item) => {
    const stateColor = alertStateColors[item.newState?.toLowerCase() ?? ''];

    return {
      ...item,
      source: annotation,
      color: stateColor ?? color,
      type: annotation.name,
      isRegion: Boolean(item.timeEnd && item.time !== item.timeEnd),
    };
  });
}

/**
 * Keeps one event per id. When an id has a panel alert and another event, the
 * other event wins. Events without an id are all kept.
 */
export function dedupAnnotations(
  annotations: AnnotationEvent[],
): AnnotationEvent[] {
  const [withId, withoutId] = partition(annotations, 'id');
  const eventsById = groupBy(withId, 'id');

  const deduped = Object.values(eventsById).map((group) => {
    if (group.length > 1 && !group.every(isPanelAlert)) {
      return group.find((event) => !isPanelAlert(event))!;
    }

    return group[0];
  });

  return [...deduped, ...withoutId];
}

function isPanelAlert(event: AnnotationEvent): boolean {
  return (event as { eventType?: string }).eventType === 'panel-alert';
}

/**
 * Collects the field names of a sample of events, so that a field the first
 * event lacks still ends up in the frame. Sampling avoids going through every
 * event of a large result. See grafana/grafana#105257.
 */
export function getLikelyAnnotationEventFieldNames(
  annotationEvents: AnnotationEvent[],
  samples = 250,
): string[] {
  const len = annotationEvents.length;
  const stride = Math.max(1, Math.floor(len / samples));
  const names = new Set<string>();

  for (let i = 0; i < len; i += stride) {
    for (const key of Object.keys(annotationEvents[i])) {
      names.add(key);
    }
  }

  if (len > 0) {
    for (const key of Object.keys(annotationEvents[len - 1])) {
      names.add(key);
    }
  }

  return Array.from(names);
}

/** Turns processed annotation events into one frame of the annotations topic. */
export function annotationEventsToDataFrame(
  annotation: AnnotationQuery,
  events: AnnotationEvent[],
): DataFrame {
  const processed = dedupAnnotations(
    postProcessQueryResult(annotation, events),
  );
  const frame = arrayToDataFrame(
    processed,
    getLikelyAnnotationEventFieldNames(processed),
  );

  frame.meta = { ...frame.meta, dataTopic: DataTopic.Annotations };

  return frame;
}
