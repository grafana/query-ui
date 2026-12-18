import { describe, expect, it } from 'vitest';

import {
  defaultRefreshIntervals,
  getAllowedIntervals,
  resolveRefreshInterval,
} from './refreshIntervals';

describe('getAllowedIntervals', () => {
  it('should hide intervals below the minimum', () => {
    expect(
      getAllowedIntervals({ intervals: ['5s', '1m'], minInterval: '30s' }),
    ).toEqual(['1m']);
  });

  it('should keep every interval without a minimum', () => {
    expect(getAllowedIntervals({ intervals: defaultRefreshIntervals })).toEqual(
      defaultRefreshIntervals,
    );
    expect(
      getAllowedIntervals({ intervals: ['5s', '1m'], minInterval: '0s' }),
    ).toEqual(['5s', '1m']);
  });

  it('should drop zero intervals and intervals too long for a timer', () => {
    expect(
      getAllowedIntervals({ intervals: ['0s', '1m', '24d', '25d', '365d'] }),
    ).toEqual(['1m', '24d']);
  });

  it('should drop intervals that do not parse', () => {
    expect(getAllowedIntervals({ intervals: ['5s', 'soon', '1m'] })).toEqual([
      '5s',
      '1m',
    ]);
  });
});

describe('resolveRefreshInterval', () => {
  it('should keep an allowed interval', () => {
    expect(
      resolveRefreshInterval({ value: '5m', intervals: ['1m', '5m'] }),
    ).toBe('5m');
  });

  it('should round a url interval down to an allowed one', () => {
    expect(
      resolveRefreshInterval({ value: '2m', intervals: ['1m', '5m'] }),
    ).toBe('1m');
  });

  it('should round down correctly when the intervals are not sorted', () => {
    expect(
      resolveRefreshInterval({ value: '2m', intervals: ['30s', '5m', '1m'] }),
    ).toBe('1m');
  });

  it('should use the smallest unsorted interval for a value below all of them', () => {
    expect(
      resolveRefreshInterval({ value: '5s', intervals: ['5m', '30s', '1m'] }),
    ).toBe('30s');
  });

  it('should use the smallest interval for a value below all of them', () => {
    expect(
      resolveRefreshInterval({ value: '5s', intervals: ['1m', '5m'] }),
    ).toBe('1m');
  });

  it('should ignore a value that is not an interval', () => {
    expect(resolveRefreshInterval({ value: 'soon', intervals: ['1m'] })).toBe(
      '',
    );
    expect(
      resolveRefreshInterval({ value: undefined, intervals: ['1m'] }),
    ).toBe('');
    expect(resolveRefreshInterval({ value: '1m', intervals: [] })).toBe('');
  });
});
