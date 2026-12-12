import {
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type { AbsoluteTimeRange } from '@grafana/data';

import {
  dragSelection,
  hitTestSelection,
  msPerPixel,
  type PlotArea,
  sameRange,
  type SelectionGesture,
} from './timeNavigatorModel';

/** How far outside an edge, in pixels, a press still grabs it. */
const handleReachPx = 6;
/** The narrowest a resize leaves the selection, in pixels. */
const minSelectionPx = 4;
/** How far the pointer moves before a press counts as a drag. */
const dragThresholdPx = 2;
/** How far the x axis has to be dragged before the panel pans. Matches XAxisInteractionAreaPlugin. */
const minAxisPanPx = 5;
/** How long keyboard changes wait for the next key before they change the time range. */
const keyboardCommitDelayMs = 400;

/**
 * A selection the user is changing, or has changed and is waiting to see
 * applied. `basis` is the selection it started from: once the selection prop
 * moves off it, the change has landed and the draft is dropped.
 */
interface Draft {
  range: AbsoluteTimeRange;
  basis: AbsoluteTimeRange;
  gesture: SelectionGesture | null;
}

/** How far the x axis is dragged, while the panel pans the plot under the selection. */
interface AxisPan {
  offsetPx: number;
  basis: AbsoluteTimeRange;
}

export interface SelectionGestureOptions {
  /** The element the panel and the selection render in. Positions are relative to it. */
  containerRef: RefObject<HTMLElement | null>;
  area: PlotArea | null;
  view: AbsoluteTimeRange;
  selection: AbsoluteTimeRange;
  onCommit: (range: AbsoluteTimeRange) => void;
}

/**
 * Lets the pointer move the selection by dragging inside it and resize it by
 * dragging an edge, and lets the keyboard nudge its edges.
 *
 * The selection draws under the panel, so the panel keeps its tooltip and its
 * drag-select everywhere. Presses reach the selection through a capturing
 * listener on the container instead: one that lands on the selection is
 * stopped before uPlot sees it, and any other press goes on to the panel.
 *
 * A change only reaches `onCommit` when the gesture ends, so the time range
 * and the queries that follow it change once per drag.
 */
export function useSelectionGestures({
  containerRef,
  area,
  view,
  selection,
  onCommit,
}: SelectionGestureOptions) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [hover, setHover] = useState<SelectionGesture | null>(null);
  const [axisPan, setAxisPan] = useState<AxisPan | null>(null);

  // The gesture in progress keeps showing its draft even if the selection
  // moves under it, as when a refresh evaluates a relative range again
  const isDraftCurrent =
    draft !== null &&
    (draft.gesture !== null || sameRange(draft.basis, selection));
  const shown = isDraftCurrent ? draft.range : selection;
  const axisPanPx =
    axisPan && sameRange(axisPan.basis, view) ? axisPan.offsetPx : 0;

  // Read by the listeners, which are attached once rather than on every render
  const latest = useRef({ area, view, selection, shown, onCommit });
  useLayoutEffect(() => {
    latest.current = { area, view, selection, shown, onCommit };
  });

  const commitTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const pendingCommit = useRef<AbsoluteTimeRange | null>(null);

  const flushKeyboardCommit = useCallback(() => {
    clearTimeout(commitTimer.current);
    const range = pendingCommit.current;
    pendingCommit.current = null;

    if (range) {
      latest.current.onCommit(range);
    }
  }, []);

  useEffect(() => () => clearTimeout(commitTimer.current), []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    let gesture: {
      kind: SelectionGesture;
      startX: number;
      start: AbsoluteTimeRange;
      range: AbsoluteTimeRange;
      moved: boolean;
    } | null = null;
    let stopAxisPan: (() => void) | null = null;
    let swallowClick = false;

    const hitTest = (event: MouseEvent) => {
      const { area, view, shown } = latest.current;
      if (!area) {
        return null;
      }

      const rect = container.getBoundingClientRect();
      return hitTestSelection(
        event.clientX - rect.left,
        event.clientY - rect.top,
        area,
        view,
        shown,
        handleReachPx,
      );
    };

    const onDragMove = (event: MouseEvent) => {
      const { area, view, selection } = latest.current;
      if (!gesture || !area) {
        return;
      }

      const deltaPx = event.clientX - gesture.startX;
      if (!gesture.moved && Math.abs(deltaPx) < dragThresholdPx) {
        return;
      }

      const perPx = msPerPixel(view, area);
      gesture.moved = true;
      gesture.range = dragSelection(
        gesture.start,
        gesture.kind,
        deltaPx * perPx,
        view,
        minSelectionPx * perPx,
      );
      setDraft({
        range: gesture.range,
        basis: selection,
        gesture: gesture.kind,
      });
    };

    const endGesture = (commit: boolean) => {
      window.removeEventListener('mousemove', onDragMove);
      window.removeEventListener('mouseup', onDragEnd);
      window.removeEventListener('keydown', onDragKey);

      const ended = gesture;
      gesture = null;

      if (!ended) {
        return;
      }

      // The press ended on the plot, which uPlot reads as a click that pins
      // its tooltip
      swallowClick = ended.moved;
      setTimeout(() => {
        swallowClick = false;
      });

      if (commit && ended.moved && !sameRange(ended.range, ended.start)) {
        // Keep showing the new range until the time range catches up
        setDraft({
          range: ended.range,
          basis: latest.current.selection,
          gesture: null,
        });
        latest.current.onCommit(ended.range);
      } else {
        setDraft(null);
      }
    };

    const onDragEnd = () => endGesture(true);

    const onDragKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        endGesture(false);
      }
    };

    const startAxisPan = (event: MouseEvent) => {
      stopAxisPan?.();

      const startX = event.clientX;
      const basis = latest.current.view;

      const onMove = (moveEvent: MouseEvent) => {
        setAxisPan({ offsetPx: moveEvent.clientX - startX, basis });
      };

      const onUp = (upEvent: MouseEvent) => {
        stop();
        // A shorter drag doesn't pan, so the view won't change to drop the offset
        if (Math.abs(upEvent.clientX - startX) < minAxisPanPx) {
          setAxisPan(null);
        }
      };

      const stop = () => {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        stopAxisPan = null;
      };

      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
      stopAxisPan = stop;
    };

    const onMouseDown = (event: MouseEvent) => {
      swallowClick = false;

      // Modified presses belong to the panel: shift zooms the y axis, and
      // ctrl or cmd adds annotations where the panel allows it
      if (
        event.button !== 0 ||
        event.shiftKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      ) {
        return;
      }

      // The panel pans on its first axis, the x axis. Let it, and move the
      // selection along with the plot until the new view arrives.
      const xAxis = container.querySelector('.u-axis');
      if (event.target instanceof Node && xAxis?.contains(event.target)) {
        startAxisPan(event);
        return;
      }

      const kind = hitTest(event);
      if (!kind) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      flushKeyboardCommit();

      const start = latest.current.shown;
      gesture = {
        kind,
        startX: event.clientX,
        start,
        range: start,
        moved: false,
      };
      setHover(kind);
      setDraft({
        range: start,
        basis: latest.current.selection,
        gesture: kind,
      });

      window.addEventListener('mousemove', onDragMove);
      window.addEventListener('mouseup', onDragEnd);
      window.addEventListener('keydown', onDragKey);
    };

    const onClick = (event: MouseEvent) => {
      if (swallowClick) {
        swallowClick = false;
        event.stopPropagation();
        event.preventDefault();
      }
    };

    const onHoverMove = (event: MouseEvent) => {
      if (!gesture && event.buttons === 0) {
        setHover(hitTest(event));
      }
    };

    const onLeave = () => {
      if (!gesture) {
        setHover(null);
      }
    };

    container.addEventListener('mousedown', onMouseDown, { capture: true });
    container.addEventListener('click', onClick, { capture: true });
    container.addEventListener('mousemove', onHoverMove);
    container.addEventListener('mouseleave', onLeave);

    return () => {
      container.removeEventListener('mousedown', onMouseDown, {
        capture: true,
      });
      container.removeEventListener('click', onClick, { capture: true });
      container.removeEventListener('mousemove', onHoverMove);
      container.removeEventListener('mouseleave', onLeave);
      window.removeEventListener('mousemove', onDragMove);
      window.removeEventListener('mouseup', onDragEnd);
      window.removeEventListener('keydown', onDragKey);
      stopAxisPan?.();
    };
  }, [containerRef, flushKeyboardCommit]);

  /**
   * Moves one edge of the selection by `deltaMs`. The time range changes once
   * the keys stop, so holding an arrow key runs one query rather than many.
   */
  const nudge = useCallback(
    (edge: 'resize-start' | 'resize-end', deltaMs: number) => {
      const { area, view, selection, shown } = latest.current;
      if (!area) {
        return;
      }

      const range = dragSelection(
        shown,
        edge,
        deltaMs,
        view,
        minSelectionPx * msPerPixel(view, area),
      );

      setDraft({ range, basis: selection, gesture: null });
      pendingCommit.current = range;
      clearTimeout(commitTimer.current);
      commitTimer.current = setTimeout(
        flushKeyboardCommit,
        keyboardCommitDelayMs,
      );
    },
    [flushKeyboardCommit],
  );

  /** Drops keyboard changes that haven't changed the time range yet. */
  const cancelNudge = useCallback(() => {
    clearTimeout(commitTimer.current);
    pendingCommit.current = null;
    setDraft(null);
  }, []);

  return {
    /** The selection to draw: the draft while one is current, else the selection. */
    shown,
    /** The gesture in progress, if any. */
    activeGesture: isDraftCurrent ? draft.gesture : null,
    /** The gesture a press at the pointer would start. */
    hover,
    /** How far to shift the selection while the x axis is dragged. */
    axisPanPx,
    nudge,
    cancelNudge,
    flushNudge: flushKeyboardCommit,
  };
}
