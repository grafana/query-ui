import { cloneDeep } from 'lodash';
import { FieldMatcherID } from '@grafana/data';

import { vizConfigPresets } from '../presets';
import { VizConfigBuilder } from './VizConfigBuilder';

describe('VizConfigBuilder.from', () => {
  it('builds a config equal to the source when nothing is changed', () => {
    const preset = vizConfigPresets.gauge.neon;

    expect(VizConfigBuilder.from(preset).build()).toEqual(preset);
  });

  it('applies standard field config changes on top of the preset', () => {
    const preset = vizConfigPresets.gauge.neon;

    const config = VizConfigBuilder.from(preset)
      .setUnit('percent')
      .setMin(0)
      .setMax(100)
      .build();

    expect(config.fieldConfig.defaults).toEqual({
      ...preset.fieldConfig.defaults,
      unit: 'percent',
      min: 0,
      max: 100,
    });
    expect(config.options).toEqual(preset.options);
  });

  it('merges custom field config and options into the preset values', () => {
    const preset = vizConfigPresets.timeseries.stackedLines;

    const config = VizConfigBuilder.from(preset)
      .setCustomFieldConfig('lineWidth', 4)
      .setOption('legend', { showLegend: false })
      .build();

    expect(config.fieldConfig.defaults.custom).toEqual({
      ...preset.fieldConfig.defaults.custom,
      lineWidth: 4,
    });
    expect(config.options.legend).toEqual({ showLegend: false });
  });

  it('leaves the source config unchanged', () => {
    const preset = vizConfigPresets.timeseries.stackedLines;
    const original = cloneDeep(preset);

    VizConfigBuilder.from(preset)
      .setUnit('bytes')
      .setCustomFieldConfig('stacking', { group: 'B' })
      .setOption('legend', { showLegend: false })
      .setOverrides((b) =>
        b.matchFieldsWithName('A-series').overrideUnit('percent'),
      )
      .build();

    expect(preset).toEqual(original);
  });

  it('keeps the source overrides and appends new ones', () => {
    const source = VizConfigBuilder.from(vizConfigPresets.stat.list)
      .setOverrides((b) => b.matchFieldsWithName('cpu').overrideUnit('percent'))
      .build();

    const config = VizConfigBuilder.from(source)
      .setOverrides((b) => b.matchFieldsWithName('mem').overrideUnit('bytes'))
      .build();

    expect(config.fieldConfig.overrides).toEqual([
      {
        matcher: { id: FieldMatcherID.byName, options: 'cpu' },
        properties: [{ id: 'unit', value: 'percent' }],
      },
      {
        matcher: { id: FieldMatcherID.byName, options: 'mem' },
        properties: [{ id: 'unit', value: 'bytes' }],
      },
    ]);
  });
});
