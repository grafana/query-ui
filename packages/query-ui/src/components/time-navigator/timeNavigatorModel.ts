import {
  type AbsoluteTimeRange,
  dateTime,
  type TimeRange,
} from '@grafana/data';

/**
 * Time range math for the time navigator. Every range here is absolute, in
 * epoch milliseconds. Nothing reads the clock: callers pass `now` in.
 */

/** The smallest span the navigator zooms in to. */
export const minViewSpanMs = 1000;

/** How many times wider than the selection "Show selection" frames the view. */
export const showSelectionFactor = 4;

export type SelectionColor = 'light-blue' | 'text';

/** A selection gesture: moving the whole region, or dragging one of its edges. */
export type SelectionGesture = 'move' | 'resize-start' | 'resize-end';

/** Where the plot area sits inside the navigator graph, in CSS pixels. */
export interface PlotArea {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function toAbsoluteRange(range: TimeRange): AbsoluteTimeRange {
  return { from: range.from.valueOf(), to: range.to.valueOf() };
}

export function toTimeRange(range: AbsoluteTimeRange): TimeRange {
  const from = dateTime(range.from);
  const to = dateTime(range.to);
  return { from, to, raw: { from, to } };
}

/** True when the range's end is the `now` keyword, so a refresh moves it. */
export function endsAtNow(range: TimeRange): boolean {
  return range.raw.to === 'now';
}

export function sameRange(a: AbsoluteTimeRange, b: AbsoluteTimeRange) {
  return a.from === b.from && a.to === b.to;
}

export function overlaps(a: AbsoluteTimeRange, b: AbsoluteTimeRange) {
  return a.from < b.to && a.to > b.from;
}

export function contains(outer: AbsoluteTimeRange, inner: AbsoluteTimeRange) {
  return inner.from >= outer.from && inner.to <= outer.to;
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

/**
 * True when a range the time series panel reports through `onChangeTimeRange`
 * is a drag-select, which the navigator turns into the selection. The panel
 * reports an x-axis pan, a double-click zoom out and its "zoom to data" button
 * the same way, but each of those reaches outside the range it shows.
 */
export function isDragSelect(
  range: AbsoluteTimeRange,
  view: AbsoluteTimeRange,
) {
  // Allows for rounding in the panel's pixel to time conversion
  const tolerance = (view.to - view.from) * 0.001;

  return range.from >= view.from - tolerance && range.to <= view.to + tolerance;
}

/**
 * True when a view change the panel reports is an x-axis pan, which keeps the
 * span. The panel has already moved its plot by then, so the navigator has to
 * take the range as it is: one it changed would leave the plot where the pan
 * left it.
 */
export function isPan(range: AbsoluteTimeRange, view: AbsoluteTimeRange) {
  const span = view.to - view.from;
  return Math.abs(range.to - range.from - span) <= span * 0.001;
}

/**
 * Scales `range` by `factor` around `anchor`: 2 zooms out, 0.5 zooms in. The
 * anchor keeps its place in the range, so anchoring on the end keeps the end.
 */
export function zoomRange(
  range: AbsoluteTimeRange,
  factor: number,
  anchor = (range.from + range.to) / 2,
): AbsoluteTimeRange {
  const span = range.to - range.from;
  const nextSpan = Math.max(span * factor, minViewSpanMs);
  const point = clamp(anchor, range.from, range.to);
  const ratio = span > 0 ? (point - range.from) / span : 0.5;

  return { from: point - nextSpan * ratio, to: point + nextSpan * (1 - ratio) };
}

/** Moves `range` by `fraction` of its span. A negative fraction moves it back. */
export function shiftRange(
  range: AbsoluteTimeRange,
  fraction: number,
): AbsoluteTimeRange {
  const delta = (range.to - range.from) * fraction;
  return { from: range.from + delta, to: range.to + delta };
}

/** A range `factor` times as wide as `selection`, centered on it. */
export function frameSelection(
  selection: AbsoluteTimeRange,
  factor = showSelectionFactor,
): AbsoluteTimeRange {
  const span = Math.max(selection.to - selection.from, minViewSpanMs) * factor;
  const center = (selection.from + selection.to) / 2;

  return { from: center - span / 2, to: center + span / 2 };
}

/**
 * Picks the point a zoom keeps in place. A view that ends at now keeps ending
 * at now, as long as the selection stays in it. Otherwise the zoom keeps the
 * selection where it is on screen.
 */
export function zoomAnchor(
  view: TimeRange,
  selection: AbsoluteTimeRange,
  factor: number,
): number {
  const current = toAbsoluteRange(view);

  if (endsAtNow(view)) {
    const keepsEnd = zoomRange(current, factor, current.to);
    if (!contains(current, selection) || contains(keepsEnd, selection)) {
      return current.to;
    }
  }

  if (overlaps(current, selection)) {
    return (selection.from + selection.to) / 2;
  }

  return (current.from + current.to) / 2;
}

/**
 * Turns a range the navigator computed, by zooming or panning, into the time
 * range to show. A view that ended in the past doesn't move into the future,
 * unless `allowFuture` is set, and a view that ends at now stays relative to
 * now, so a refresh moves it along.
 *
 * A view relative to now counts as ending at now even when it was evaluated a
 * while ago, so its own end is the clock it is compared with.
 */
export function toViewRange(
  next: AbsoluteTimeRange,
  current: TimeRange,
  now: number,
  allowFuture = false,
): TimeRange {
  const currentTo = current.to.valueOf();
  const clock = endsAtNow(current) ? currentTo : now;
  const span = Math.max(next.to - next.from, minViewSpanMs);
  const limit = allowFuture || currentTo > clock ? Infinity : clock;
  const to = Math.min(next.to, limit);
  const tolerance = Math.max(1000, span * 0.001);

  if (Math.abs(to - clock) <= tolerance) {
    const relativeSpan = roundSpan(span);
    return {
      from: dateTime(now - relativeSpan),
      to: dateTime(now),
      raw: { from: `now-${formatRelativeSpan(relativeSpan)}`, to: 'now' },
    };
  }

  return toTimeRange({ from: to - span, to });
}

const relativeUnits = [
  ['d', 86400],
  ['h', 3600],
  ['m', 60],
] as const;

const roundingUnitsMs = [86400_000, 3600_000, 60_000, 1000];

/**
 * Rounds a span to the largest unit no bigger than a twentieth of it, so a
 * relative range reads `now-54h` rather than `now-195437s`. The view moves by
 * at most a few percent.
 */
export function roundSpan(spanMs: number): number {
  const unit =
    roundingUnitsMs.find((size) => size <= spanMs * 0.05) ?? roundingUnitsMs[3];
  return Math.max(unit, Math.round(spanMs / unit) * unit);
}

/** Writes a span in the largest unit that divides it, such as `2d`, `36h` or `90m`. */
export function formatRelativeSpan(spanMs: number): string {
  const seconds = Math.max(1, Math.round(spanMs / 1000));

  for (const [unit, size] of relativeUnits) {
    if (seconds % size === 0) {
      return `${seconds / size}${unit}`;
    }
  }

  return `${seconds}s`;
}

/**
 * The selection after a gesture moved it by `deltaMs`. It can't be dragged
 * further out of `bounds` than it started, and a resize keeps it at least
 * `minSpanMs` wide.
 */
export function dragSelection(
  start: AbsoluteTimeRange,
  gesture: SelectionGesture,
  deltaMs: number,
  bounds: AbsoluteTimeRange,
  minSpanMs: number,
): AbsoluteTimeRange {
  const min = Math.min(bounds.from, start.from);
  const max = Math.max(bounds.to, start.to);

  switch (gesture) {
    case 'move': {
      const span = start.to - start.from;
      const from = clamp(start.from + deltaMs, min, max - span);
      return { from, to: from + span };
    }
    case 'resize-start':
      return {
        from: clamp(start.from + deltaMs, min, start.to - minSpanMs),
        to: start.to,
      };
    case 'resize-end':
      return {
        from: start.from,
        to: clamp(start.to + deltaMs, start.from + minSpanMs, max),
      };
  }
}

/**
 * Finds the gesture a press at `x`, `y` starts: near a visible edge resizes
 * the selection, inside it moves it, and anywhere else leaves the press to the
 * panel. Each edge reaches `handlePx` out from the selection, and at most a
 * third of the way in, so even a narrow selection keeps a middle to grab.
 */
export function hitTestSelection(
  x: number,
  y: number,
  area: PlotArea,
  view: AbsoluteTimeRange,
  selection: AbsoluteTimeRange,
  handlePx: number,
): SelectionGesture | null {
  const right = area.left + area.width;

  if (
    x < area.left ||
    x > right ||
    y < area.top ||
    y > area.top + area.height
  ) {
    return null;
  }

  const startX = timeToX(selection.from, view, area);
  const endX = timeToX(selection.to, view, area);
  const inward = Math.min(handlePx, Math.max(0, (endX - startX) / 3));
  const isStartVisible = startX >= area.left && startX <= right;
  const isEndVisible = endX >= area.left && endX <= right;
  const nearStart =
    isStartVisible && x >= startX - handlePx && x <= startX + inward;
  const nearEnd = isEndVisible && x <= endX + handlePx && x >= endX - inward;

  if (nearStart && nearEnd) {
    return x - startX < endX - x ? 'resize-start' : 'resize-end';
  }

  if (nearStart) {
    return 'resize-start';
  }

  if (nearEnd) {
    return 'resize-end';
  }

  return x > startX && x < endX ? 'move' : null;
}

/** The x position of `time` in the plot area, in CSS pixels from the graph's left edge. */
export function timeToX(
  time: number,
  view: AbsoluteTimeRange,
  area: PlotArea,
): number {
  const span = view.to - view.from;
  return area.left + ((time - view.from) / (span || 1)) * area.width;
}

export function msPerPixel(view: AbsoluteTimeRange, area: PlotArea): number {
  return (view.to - view.from) / (area.width || 1);
}
