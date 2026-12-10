import { FieldType, toDataFrame } from '@grafana/data';

import { findTemplates } from './findTemplates';

describe('findTemplates', () => {
  it('finds the strings with a variable expression in the field config', () => {
    const templates = findTemplates(
      {
        defaults: {
          displayName: '${__field.name} in $env',
          unit: 'short',
          links: [{ title: 'Logs', url: '/logs?${__url.params}' }],
        },
        overrides: [
          {
            matcher: { id: 'byName', options: 'cpu' },
            properties: [{ id: 'displayName', value: 'CPU [[env]]' }],
          },
        ],
      },
      [],
    );

    expect(templates).toEqual([
      '${__field.name} in $env',
      '/logs?${__url.params}',
      'CPU [[env]]',
    ]);
  });

  it('finds the templates in the config the frames came with', () => {
    const frame = toDataFrame({
      fields: [
        {
          name: 'traceId',
          type: FieldType.string,
          values: ['abc'],
          config: { links: [{ title: 'Trace', url: '/trace/${__value.raw}' }] },
        },
      ],
    });

    expect(findTemplates({ defaults: {}, overrides: [] }, [frame])).toEqual([
      '/trace/${__value.raw}',
    ]);
  });

  it('lists a template once, however often it appears', () => {
    const templates = findTemplates(
      {
        defaults: { displayName: '$env' },
        overrides: [
          {
            matcher: { id: 'byName', options: 'cpu' },
            properties: [{ id: 'displayName', value: '$env' }],
          },
        ],
      },
      [],
    );

    expect(templates).toEqual(['$env']);
  });
});
