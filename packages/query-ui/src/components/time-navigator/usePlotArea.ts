import { type RefObject, useLayoutEffect, useState } from 'react';

import type { PlotArea } from './timeNavigatorModel';

/**
 * Tracks where the panel's plot area sits inside `containerRef`, so the
 * navigator can draw on top of it. The panel plugin doesn't hand out its uPlot
 * instance, so this finds uPlot's `.u-over` element instead and measures it
 * whenever it is replaced or changes size.
 *
 * Returns null until the panel renders a plot, and while it shows no plot, such
 * as when it has no data.
 */
export function usePlotArea(
  containerRef: RefObject<HTMLElement | null>,
): PlotArea | null {
  const [area, setArea] = useState<PlotArea | null>(null);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    let over: Element | null = null;

    const measure = () => {
      if (!over) {
        setArea(null);
        return;
      }

      const outer = container.getBoundingClientRect();
      const inner = over.getBoundingClientRect();

      // uPlot adds a new plot to the page before it sizes it, which it does a
      // microtask later. Keep the last area until then, so the selection
      // isn't torn down, and its focus lost, every time the plot is rebuilt.
      if (inner.width === 0 || inner.height === 0) {
        return;
      }

      const next = {
        left: inner.left - outer.left,
        top: inner.top - outer.top,
        width: inner.width,
        height: inner.height,
      };

      setArea((prev) => (prev && isSameArea(prev, next) ? prev : next));
    };

    const resizeObserver = new ResizeObserver(measure);

    // uPlot builds a new plot, and with it a new `.u-over`, whenever the
    // panel's config changes
    const findOver = () => {
      const next = container.querySelector('.u-over');
      if (next === over) {
        return;
      }

      if (over) {
        resizeObserver.unobserve(over);
      }

      over = next;

      if (over) {
        resizeObserver.observe(over);
      }

      measure();
    };

    const mutationObserver = new MutationObserver(findOver);
    mutationObserver.observe(container, { childList: true, subtree: true });
    // The plot area can move without changing size, as when the container does
    resizeObserver.observe(container);
    findOver();

    return () => {
      mutationObserver.disconnect();
      resizeObserver.disconnect();
    };
  }, [containerRef]);

  return area;
}

function isSameArea(a: PlotArea, b: PlotArea) {
  return (
    a.left === b.left &&
    a.top === b.top &&
    a.width === b.width &&
    a.height === b.height
  );
}
