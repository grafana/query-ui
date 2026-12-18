import { dateTime, type TimeRange } from '@grafana/data';

import {
  getMoveDurations,
  getShiftedTimeRange,
  getZoomedTimeRange,
  isValidTimeRange,
} from './utils';

function range(from: string, to: string): TimeRange {
  const f = dateTime(from);
  const t = dateTime(to);
  return { from: f, to: t, raw: { from: f, to: t } };
}

const hour = range('2024-01-01T12:00:00Z', '2024-01-01T13:00:00Z');

describe('getZoomedTimeRange', () => {
  it('should double the span around the center', () => {
    const zoomed = getZoomedTimeRange(hour, 2);
    expect(zoomed.from.toISOString()).toBe('2024-01-01T11:30:00.000Z');
    expect(zoomed.to.toISOString()).toBe('2024-01-01T13:30:00.000Z');
  });

  it('should zoom a zero span out to 30 seconds', () => {
    const zoomed = getZoomedTimeRange(
      range('2024-01-01T12:00:00Z', '2024-01-01T12:00:00Z'),
      2,
    );
    expect(zoomed.from.toISOString()).toBe('2024-01-01T11:59:45.000Z');
    expect(zoomed.to.toISOString()).toBe('2024-01-01T12:00:15.000Z');
  });
});

describe('getShiftedTimeRange', () => {
  it('should shift the range back by half its span', () => {
    const shifted = getShiftedTimeRange({
      direction: 'backward',
      timeRange: hour,
    });
    expect(shifted.from.toISOString()).toBe('2024-01-01T11:30:00.000Z');
    expect(shifted.to.toISOString()).toBe('2024-01-01T12:30:00.000Z');
  });

  it('should shift the range forward by half its span', () => {
    const shifted = getShiftedTimeRange({
      direction: 'forward',
      timeRange: hour,
    });
    expect(shifted.from.toISOString()).toBe('2024-01-01T12:30:00.000Z');
    expect(shifted.to.toISOString()).toBe('2024-01-01T13:30:00.000Z');
  });
});

describe('isValidTimeRange', () => {
  it('should accept a valid range', () => {
    expect(isValidTimeRange(hour)).toBe(true);
  });

  it('should reject a range with an invalid date', () => {
    expect(isValidTimeRange(range('2024-01-01T12:00:00Z', 'not a date'))).toBe(
      false,
    );
  });
});

describe('getMoveDurations', () => {
  it('should give half the span for both directions', () => {
    const now = dateTime('2024-01-02T00:00:00Z').valueOf();
    expect(getMoveDurations(hour, now)).toEqual({
      moveBackwardDuration: '30m',
      moveForwardDuration: '30m',
    });
  });

  it('should hide the forward duration when the move would pass now', () => {
    const now = dateTime('2024-01-01T13:15:00Z').valueOf();
    expect(getMoveDurations(hour, now).moveForwardDuration).toBeUndefined();
  });
});
