import { lastValueFrom } from 'rxjs';
import {
  AnnotationEventFieldSource,
  type AnnotationEventMappings,
  FieldType,
  toDataFrame,
} from '@grafana/data';

import { getAnnotationsFromData } from './standardAnnotationSupport';

vi.mock('@grafana/runtime', () => ({ config: {} }));

function eventsFrom(
  fields: Array<{ name: string; type?: FieldType; values: unknown[] }>,
  mappings?: AnnotationEventMappings,
) {
  return lastValueFrom(
    getAnnotationsFromData([toDataFrame({ fields })], mappings),
  );
}

const time = { name: 'time', type: FieldType.time, values: [1000, 2000, 3000] };

describe('getAnnotationsFromData', () => {
  describe('splitting values', () => {
    it('splits a comma separated tags string into an array', async () => {
      const events = await eventsFrom([
        time,
        { name: 'text', values: ['a', 'b', 'c'] },
        { name: 'tags', values: ['one,two', 'three', 'four,five,six'] },
      ]);

      expect(events.map((e) => e.tags)).toEqual([
        ['one', 'two'],
        ['three'],
        ['four', 'five', 'six'],
      ]);
    });

    it('keeps tags that are already an array', async () => {
      const events = await eventsFrom([
        time,
        { name: 'text', values: ['a', 'b', 'c'] },
        {
          name: 'tags',
          values: [['one,two'], ['three'], []],
        },
      ]);

      expect(events.map((e) => e.tags)).toEqual([['one,two'], ['three'], []]);
    });

    it('does not split fields that have no separator', async () => {
      const events = await eventsFrom([
        time,
        { name: 'text', values: ['a,b', 'c,d', 'e,f'] },
        { name: 'title', values: ['x,y', 'z', 'w'] },
      ]);

      expect(events.map((e) => e.text)).toEqual(['a,b', 'c,d', 'e,f']);
      expect(events.map((e) => e.title)).toEqual(['x,y', 'z', 'w']);
    });

    it('splits a tags value set as text in the mappings', async () => {
      const events = await eventsFrom(
        [time, { name: 'text', values: ['a', 'b', 'c'] }],
        {
          tags: { source: AnnotationEventFieldSource.Text, value: 'x,y' },
        },
      );

      expect(events.map((e) => e.tags)).toEqual([
        ['x', 'y'],
        ['x', 'y'],
        ['x', 'y'],
      ]);
    });
  });

  describe('empty values', () => {
    it('leaves a field off the event when its value is null or undefined', async () => {
      const events = await eventsFrom([
        time,
        { name: 'text', values: ['a', 'b', 'c'] },
        { name: 'tags', values: [null, undefined, 'one,two'] },
      ]);

      expect(events[0]).not.toHaveProperty('tags');
      expect(events[1]).not.toHaveProperty('tags');
      expect(events[2].tags).toEqual(['one', 'two']);
    });

    it('keeps falsy values that are not null or undefined', async () => {
      const events = await eventsFrom([
        time,
        { name: 'text', values: ['a', 'b', 'c'] },
        { name: 'tags', values: ['', 'x', 'y'] },
        { name: 'id', type: FieldType.number, values: [0, 1, 2] },
      ]);

      expect(events[0].tags).toEqual(['']);
      expect(events[0].id).toBe(0);
    });
  });
});
