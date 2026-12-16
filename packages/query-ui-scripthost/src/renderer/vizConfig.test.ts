import { describe, expect, it } from 'vitest';

import { buildVizConfig } from './vizConfig';

describe('buildVizConfig', () => {
  it('falls back to a time series for an unknown visualization', () => {
    expect(buildVizConfig({ viz: 'iframe' }).pluginId).toBe('timeseries');
  });

  it('applies standard field config', () => {
    const { fieldConfig } = buildVizConfig({
      viz: 'stat',
      unit: 'percent',
      min: 0,
      max: 10,
      decimals: 1.6,
    });

    expect(fieldConfig.defaults).toMatchObject({
      unit: 'percent',
      min: 0,
      max: 10,
      decimals: 2,
    });
  });

  it('sets only allowlisted panel options with primitive values', () => {
    const { options } = buildVizConfig({
      viz: 'stat',
      options: {
        colorMode: 'background',
        graphMode: 'area',
        content: '<b>x</b>',
        textMode: { x: 1 },
      },
    }) as { options: Record<string, unknown> };

    expect(options.colorMode).toBe('background');
    expect(options.graphMode).toBe('area');
    expect(options).not.toHaveProperty('content');
    expect(options.textMode).not.toEqual({ x: 1 });
  });

  it('sets only allowlisted custom field config', () => {
    const { fieldConfig } = buildVizConfig({
      viz: 'timeseries',
      custom: { fillOpacity: 20, hideFrom: true },
    });
    const custom = fieldConfig.defaults.custom as Record<string, unknown>;

    expect(custom.fillOpacity).toBe(20);
    expect(custom.hideFrom).not.toBe(true);
  });

  it('turns thresholds into absolute steps and colors by them', () => {
    const { fieldConfig } = buildVizConfig({
      viz: 'stat',
      thresholds: [
        { value: null, color: 'green' },
        { value: 80, color: 'red' },
      ],
    });

    expect(fieldConfig.defaults.thresholds).toEqual({
      mode: 'absolute',
      steps: [
        { value: -Infinity, color: 'green' },
        { value: 80, color: 'red' },
      ],
    });
    expect(fieldConfig.defaults.color).toEqual({ mode: 'thresholds' });
  });

  it('drops thresholds with a step that has no numeric value', () => {
    const { fieldConfig } = buildVizConfig({
      viz: 'stat',
      thresholds: [{ color: 'green' }, { value: 'high', color: 'red' }],
    });

    expect(fieldConfig.defaults.thresholds).not.toEqual(
      expect.objectContaining({ mode: 'absolute' }),
    );
  });

  it('keeps a fixed color over threshold colors and rejects CSS in colors', () => {
    expect(
      buildVizConfig({ color: 'purple', thresholds: [{ color: 'red' }] })
        .fieldConfig.defaults.color,
    ).toEqual({
      mode: 'fixed',
      fixedColor: 'purple',
    });
    expect(
      buildVizConfig({ color: 'red; x: url(y)' }).fieldConfig.defaults.color,
    ).not.toEqual(expect.objectContaining({ fixedColor: expect.anything() }));
  });

  it('maps reducer, legend and stack shorthands', () => {
    const stat = buildVizConfig({ viz: 'stat', reducer: 'max' });
    const statOptions = stat.options as { reduceOptions: { calcs: string[] } };
    expect(statOptions.reduceOptions.calcs).toEqual(['max']);

    const ts = buildVizConfig({
      viz: 'timeseries',
      legend: 'hidden',
      stack: 'percent',
    });
    expect((ts.options as { legend: unknown }).legend).toMatchObject({
      showLegend: false,
    });
    expect(
      (ts.fieldConfig.defaults.custom as Record<string, unknown>).stacking,
    ).toEqual({
      mode: 'percent',
      group: 'A',
    });
  });
});
