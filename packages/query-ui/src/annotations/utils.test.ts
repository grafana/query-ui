import {
  type AnnotationEvent,
  type AnnotationQuery,
  createTheme,
  DataTopic,
} from '@grafana/data';

import {
  annotationEventsToDataFrame,
  dedupAnnotations,
  getLikelyAnnotationEventFieldNames,
  postProcessQueryResult,
} from './utils';

vi.mock('@grafana/runtime', async () => {
  const { createTheme } = await import('@grafana/data');
  return { config: { theme2: createTheme() } };
});

const theme = createTheme();

const query: AnnotationQuery = {
  name: 'Deploys',
  enable: true,
  iconColor: 'purple',
  datasource: { uid: 'test-ds' },
};

describe('postProcessQueryResult', () => {
  it('stamps events with the color, name and source of the annotation', () => {
    const [event] = postProcessQueryResult(query, [{ time: 1, text: 'a' }]);

    expect(event.color).toBe(theme.visualization.getColorByName('purple'));
    expect(event.type).toBe('Deploys');
    expect(event.source).toBe(query);
    expect(event.isRegion).toBe(false);
  });

  it('marks events with a different end time as regions', () => {
    const [region, point] = postProcessQueryResult(query, [
      { time: 1, timeEnd: 5 },
      { time: 1, timeEnd: 1 },
    ]);

    expect(region.isRegion).toBe(true);
    expect(point.isRegion).toBe(false);
  });

  it('colors alert state changes by the new state', () => {
    const events = postProcessQueryResult(query, [
      { newState: 'Alerting' },
      { newState: 'normal' },
      { newState: 'nodata' },
    ]);

    expect(events.map((e) => e.color)).toEqual(['red', 'green', 'gray']);
  });

  it('leaves snapshot data out of the source', () => {
    const withSnapshot = { ...query, snapshotData: [{ time: 1 }] };
    const [event] = postProcessQueryResult(withSnapshot, [{ time: 1 }]);

    expect(event.source.snapshotData).toBeUndefined();
    expect(withSnapshot.snapshotData).toBeDefined();
  });
});

describe('dedupAnnotations', () => {
  it('keeps one event per id, preferring the one that is not a panel alert', () => {
    const alert = { id: '1', text: 'alert', eventType: 'panel-alert' };
    const annotation = { id: '1', text: 'annotation' };
    const withoutId = { text: 'no id' };

    const result = dedupAnnotations([
      alert,
      annotation,
      withoutId,
    ] as AnnotationEvent[]);

    expect(result).toEqual([annotation, withoutId]);
  });
});

describe('getLikelyAnnotationEventFieldNames', () => {
  it('includes fields that only later events have', () => {
    const events: AnnotationEvent[] = [
      { time: 1 },
      { time: 2, text: 'b' },
      { time: 3, tags: ['c'] },
    ];

    expect(getLikelyAnnotationEventFieldNames(events, 1)).toEqual(
      expect.arrayContaining(['time', 'tags']),
    );
    expect(getLikelyAnnotationEventFieldNames(events).sort()).toEqual([
      'tags',
      'text',
      'time',
    ]);
  });
});

describe('annotationEventsToDataFrame', () => {
  it('returns one frame of the annotations topic', () => {
    const frame = annotationEventsToDataFrame(query, [
      { time: 1, text: 'a' },
      { time: 2, text: 'b' },
    ]);

    expect(frame.meta?.dataTopic).toBe(DataTopic.Annotations);
    expect(frame.length).toBe(2);
    expect(frame.fields.find((f) => f.name === 'text')?.values).toEqual([
      'a',
      'b',
    ]);
  });
});
