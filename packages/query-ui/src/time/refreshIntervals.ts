import { rangeUtil } from '@grafana/data';

/** The auto-refresh intervals `TimeRangeRefresh` offers by default, the same list as Scenes. */
export const defaultRefreshIntervals = [
  '5s',
  '10s',
  '30s',
  '1m',
  '5m',
  '15m',
  '30m',
  '1h',
  '2h',
  '1d',
];

// `setInterval` stores its delay as a 32-bit signed integer: a longer delay
// overflows and fires immediately.
const maxTimerDelayMs = 2147483647;

/**
 * The intervals that are at least `minInterval`, in their original order.
 * Intervals that don't parse, are zero, or exceed the longest delay
 * `setInterval` supports (about 24.8 days) are dropped. An empty or zero `minInterval`
 * keeps every valid interval.
 */
export function getAllowedIntervals({
  intervals,
  minInterval,
}: {
  intervals: string[];
  minInterval?: string;
}): string[] {
  // A minimum that doesn't parse hides nothing.
  const minMs = (minInterval && toMs(minInterval)) || 0;

  return intervals.filter((interval) => {
    const ms = toMs(interval);

    return ms !== undefined && ms > 0 && ms <= maxTimerDelayMs && ms >= minMs;
  });
}

/**
 * The URL value as an allowed interval, rounded down to the closest one. A
 * value below every allowed interval becomes the smallest one. The order of
 * `intervals` doesn't matter. Returns `''`
 * when the value isn't an interval or nothing is allowed.
 */
export function resolveRefreshInterval({
  value,
  intervals,
}: {
  value: string | undefined;
  intervals: string[];
}): string {
  if (!value || intervals.length === 0 || !isIntervalString(value)) {
    return '';
  }

  if (intervals.includes(value)) {
    return value;
  }

  const valueMs = rangeUtil.intervalToMs(value);
  // `intervals` has no ordering requirement, so scan a sorted copy.
  const sorted = [...intervals].sort(
    (a, b) => rangeUtil.intervalToMs(a) - rangeUtil.intervalToMs(b),
  );
  let selected = sorted[0];

  for (const interval of sorted.slice(1)) {
    if (rangeUtil.intervalToMs(interval) > valueMs) {
      break;
    }

    selected = interval;
  }

  return selected;
}

function isIntervalString(value: string): boolean {
  try {
    return rangeUtil.describeInterval(value).count > 0;
  } catch {
    return false;
  }
}

function toMs(interval: string): number | undefined {
  try {
    return rangeUtil.intervalToMs(interval);
  } catch {
    return undefined;
  }
}
