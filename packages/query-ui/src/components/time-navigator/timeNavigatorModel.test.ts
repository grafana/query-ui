import { dateTime, type TimeRange } from '@grafana/data';

import {
  dragSelection,
  formatRelativeSpan,
  frameSelection,
  hitTestSelection,
  isDragSelect,
  isPan,
  roundSpan,
  shiftRange,
  timeToX,
  toViewRange,
  zoomAnchor,
  zoomRange,
} from './timeNavigatorModel';

const hour = 60 * 60 * 1000;
const now = Date.UTC(2026, 11, 10, 12, 0, 0);

function absolute(from: number, to: number): TimeRange {
  return {
    from: dateTime(from),
    to: dateTime(to),
    raw: { from: dateTime(from), to: dateTime(to) },
  };
}

function relative(
  span: string,
  evaluatedAt: number,
  spanMs: number,
): TimeRange {
  return {
    from: dateTime(evaluatedAt - spanMs),
    to: dateTime(evaluatedAt),
    raw: { from: `now-${span}`, to: 'now' },
  };
}

describe('isDragSelect', () => {
  const view = { from: 0, to: 1000 };

  it('treats a range inside the view as a drag-select', () => {
    expect(isDragSelect({ from: 100, to: 400 }, view)).toBe(true);
    expect(isDragSelect({ from: 0, to: 1000 }, view)).toBe(true);
  });

  it('treats a range reaching outside the view as a view change', () => {
    // x-axis pan
    expect(isDragSelect({ from: 50, to: 1050 }, view)).toBe(false);
    // double-click zoom out
    expect(isDragSelect({ from: -500, to: 1500 }, view)).toBe(false);
  });
});

describe('isPan', () => {
  const view = { from: 0, to: 1000 };

  it('tells an x-axis pan, which keeps the span, from a zoom out', () => {
    expect(isPan({ from: 300, to: 1300 }, view)).toBe(true);
    expect(isPan({ from: -500, to: 1500 }, view)).toBe(false);
  });
});

describe('zoomRange', () => {
  it('keeps the anchor at its place in the range', () => {
    expect(zoomRange({ from: 0, to: 1000 * 100 }, 2, 25_000)).toEqual({
      from: -25_000,
      to: 175_000,
    });
  });

  it('keeps the end exactly when anchored on it', () => {
    const range = { from: now - 24 * hour, to: now };
    expect(zoomRange(range, 0.5, now).to).toBe(now);
  });

  it('never zooms in below one second', () => {
    const zoomed = zoomRange({ from: 0, to: 1500 }, 0.5);
    expect(zoomed.to - zoomed.from).toBe(1000);
  });
});

describe('zoomAnchor', () => {
  it('keeps a view that ends at now ending at now while the selection stays in view', () => {
    const view = relative('24h', now, 24 * hour);
    const selection = { from: now - hour, to: now };

    expect(zoomAnchor(view, selection, 0.5)).toBe(now);
  });

  it('anchors on the selection when keeping the end would hide it', () => {
    const view = relative('24h', now, 24 * hour);
    const selection = { from: now - 20 * hour, to: now - 18 * hour };

    expect(zoomAnchor(view, selection, 0.5)).toBe(now - 19 * hour);
  });

  it('anchors on the middle of the view when the selection is outside it', () => {
    const view = absolute(now - 10 * hour, now - 8 * hour);

    expect(zoomAnchor(view, { from: now - hour, to: now }, 2)).toBe(
      now - 9 * hour,
    );
  });
});

describe('toViewRange', () => {
  it('keeps a view that ends at now relative to now', () => {
    const current = relative('24h', now, 24 * hour);
    const next = zoomRange({ from: now - 24 * hour, to: now }, 2, now);

    const range = toViewRange(next, current, now + 5 * 60 * 1000);

    expect(range.raw).toEqual({ from: 'now-2d', to: 'now' });
  });

  it('stops a view at now instead of moving it into the future', () => {
    const current = absolute(now - 6 * hour, now - 2 * hour);
    const next = shiftRange({ from: now - 6 * hour, to: now - 2 * hour }, 1);

    const range = toViewRange(next, current, now);

    expect(range.raw).toEqual({ from: 'now-4h', to: 'now' });
  });

  it('turns a view that moves off now into an absolute range', () => {
    const current = relative('24h', now, 24 * hour);
    const next = shiftRange({ from: now - 24 * hour, to: now }, -0.5);

    const range = toViewRange(next, current, now);

    expect(range.from.valueOf()).toBe(now - 36 * hour);
    expect(range.to.valueOf()).toBe(now - 12 * hour);
    expect(typeof range.raw.to).not.toBe('string');
  });

  it('moves a view into the future when asked to', () => {
    const current = relative('24h', now, 24 * hour);
    const next = shiftRange({ from: now - 24 * hour, to: now }, 0.25);

    const range = toViewRange(next, current, now, true);

    expect(range.to.valueOf()).toBe(now + 6 * hour);
  });

  it('lets a view already in the future move further', () => {
    const current = absolute(now + hour, now + 2 * hour);
    const next = shiftRange({ from: now + hour, to: now + 2 * hour }, 1);

    expect(toViewRange(next, current, now).to.valueOf()).toBe(now + 3 * hour);
  });
});

describe('formatRelativeSpan', () => {
  it.each([
    [48 * hour, '2d'],
    [36 * hour, '36h'],
    [7 * 24 * hour, '7d'],
    [90 * 60 * 1000, '90m'],
    [22.5 * 60 * 1000, '1350s'],
  ])('writes %i ms as %s', (span, expected) => {
    expect(formatRelativeSpan(span)).toBe(expected);
  });
});

describe('roundSpan', () => {
  it.each([
    [54 * hour + 17 * 60 * 1000 + 17_550, 54 * hour],
    [22.5 * 60 * 1000, 23 * 60 * 1000],
    [12 * hour, 12 * hour],
    [1500, 2000],
  ])('rounds %i ms to %i ms', (span, expected) => {
    expect(roundSpan(span)).toBe(expected);
  });
});

describe('frameSelection', () => {
  it('centers a range four times as wide on the selection', () => {
    expect(frameSelection({ from: 1000, to: 2000 })).toEqual({
      from: -500,
      to: 3500,
    });
  });
});

describe('dragSelection', () => {
  const bounds = { from: 0, to: 1000 };
  const start = { from: 400, to: 600 };

  it('moves the whole selection', () => {
    expect(dragSelection(start, 'move', 100, bounds, 10)).toEqual({
      from: 500,
      to: 700,
    });
  });

  it('stops a move at the edge of the view', () => {
    expect(dragSelection(start, 'move', 900, bounds, 10)).toEqual({
      from: 800,
      to: 1000,
    });
  });

  it('lets a selection that starts out of view move back into it', () => {
    const outside = { from: -300, to: 100 };

    expect(dragSelection(outside, 'move', 200, bounds, 10)).toEqual({
      from: -100,
      to: 300,
    });
    expect(dragSelection(outside, 'move', -200, bounds, 10)).toEqual(outside);
  });

  it('resizes one edge and keeps the minimum span', () => {
    expect(dragSelection(start, 'resize-start', -100, bounds, 10)).toEqual({
      from: 300,
      to: 600,
    });
    expect(dragSelection(start, 'resize-end', -500, bounds, 10)).toEqual({
      from: 400,
      to: 410,
    });
  });
});

describe('hitTestSelection', () => {
  const area = { left: 50, top: 10, width: 1000, height: 80 };
  const view = { from: 0, to: 1000 };
  const selection = { from: 400, to: 600 };
  const hit = (x: number, y = 50) =>
    hitTestSelection(x, y, area, view, selection, 6);

  it('resizes near an edge and moves inside', () => {
    expect(timeToX(400, view, area)).toBe(450);
    expect(hit(446)).toBe('resize-start');
    expect(hit(455)).toBe('resize-start');
    expect(hit(550)).toBe('move');
    expect(hit(652)).toBe('resize-end');
  });

  it('leaves presses outside the selection and the plot to the panel', () => {
    expect(hit(300)).toBeNull();
    expect(hit(550, 5)).toBeNull();
    expect(hit(20)).toBeNull();
  });

  it('keeps a middle to grab in a narrow selection', () => {
    const narrow = { from: 400, to: 409 };

    expect(hitTestSelection(454.5, 50, area, view, narrow, 6)).toBe('move');
    expect(hitTestSelection(449, 50, area, view, narrow, 6)).toBe(
      'resize-start',
    );
    expect(hitTestSelection(461, 50, area, view, narrow, 6)).toBe('resize-end');
  });

  it('only grabs the edges that are in view', () => {
    const clipped = { from: -100, to: 300 };

    expect(hitTestSelection(52, 50, area, view, clipped, 6)).toBe('move');
  });
});
