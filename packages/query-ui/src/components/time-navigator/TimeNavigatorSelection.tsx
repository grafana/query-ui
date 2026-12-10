import { css, cx } from '@emotion/css';
import {
  type KeyboardEvent,
  type RefObject,
  useLayoutEffect,
  useState,
} from 'react';
import {
  type AbsoluteTimeRange,
  colorManipulator,
  dateTimeFormat,
  type GrafanaTheme2,
  intervalToAbbreviatedDurationString,
} from '@grafana/data';
import { DEFAULT_ANNOTATION_COLOR, Icon, useStyles2 } from '@grafana/ui';

import { clamp, overlaps, type PlotArea, timeToX } from './timeNavigatorModel';
import { useSelectionGestures } from './useSelectionGestures';

/** Height of the bar under the plot that marks the selection, like a region annotation's marker. */
const markerHeight = 5;
/** Half the width the drag label is assumed to take, to keep it inside the plot. */
const labelHalfWidth = 90;

export interface TimeNavigatorSelectionProps {
  containerRef: RefObject<HTMLElement | null>;
  area: PlotArea;
  view: AbsoluteTimeRange;
  selection: AbsoluteTimeRange;
  timeZone: string;
  onChange: (range: AbsoluteTimeRange) => void;
  onShowSelection: () => void;
}

/**
 * Draws the selection as a region annotation on the navigator's plot, and lets
 * the user move it and resize it.
 *
 * Renders two layers, which the graph stacks around the panel: the region goes
 * under the panel, so the series and the tooltip stay on top of it, and the
 * label and the off-screen indicator go over it.
 */
export function TimeNavigatorSelection({
  containerRef,
  area,
  view,
  selection,
  timeZone,
  onChange,
  onShowSelection,
}: TimeNavigatorSelectionProps) {
  const styles = useStyles2(getStyles);
  const [hasKeyboardFocus, setHasKeyboardFocus] = useState(false);
  const {
    shown,
    activeGesture,
    hover,
    axisPanPx,
    nudge,
    cancelNudge,
    flushNudge,
  } = useSelectionGestures({
    containerRef,
    area,
    view,
    selection,
    onCommit: onChange,
  });

  const viewSpan = view.to - view.from;
  const plotRight = area.left + area.width;
  const startX = timeToX(shown.from, view, area) + axisPanPx;
  const endX = timeToX(shown.to, view, area) + axisPanPx;
  const left = clamp(startX, area.left, plotRight);
  const right = clamp(endX, area.left, plotRight);
  const isStartVisible = startX >= area.left && startX <= plotRight;
  const isEndVisible = endX >= area.left && endX <= plotRight;
  const isInView = overlaps(shown, view) && right > left;
  const isActive = activeGesture !== null || hover !== null;

  const onHandleKeyDown = (
    edge: 'resize-start' | 'resize-end',
    event: KeyboardEvent,
  ) => {
    const step = viewSpan * (event.shiftKey ? 0.1 : 0.01);
    const deltas: Record<string, number> = {
      ArrowLeft: -step,
      ArrowDown: -step,
      ArrowRight: step,
      ArrowUp: step,
      PageDown: -step * 10,
      PageUp: step * 10,
    };

    if (event.key === 'Escape') {
      cancelNudge();
      return;
    }

    if (event.key in deltas) {
      event.preventDefault();
      nudge(edge, deltas[event.key]);
    }
  };

  const handleProps = (edge: 'resize-start' | 'resize-end') => {
    const value = edge === 'resize-start' ? shown.from : shown.to;

    return {
      role: 'slider',
      tabIndex: 0,
      'aria-label':
        edge === 'resize-start' ? 'Selection start' : 'Selection end',
      'aria-valuemin': edge === 'resize-start' ? view.from : shown.from,
      'aria-valuemax': edge === 'resize-start' ? shown.to : view.to,
      'aria-valuenow': value,
      'aria-valuetext': dateTimeFormat(value, { timeZone }),
      onKeyDown: (event: KeyboardEvent) => onHandleKeyDown(edge, event),
      onFocus: () => setHasKeyboardFocus(true),
      onBlur: () => {
        setHasKeyboardFocus(false);
        flushNudge();
      },
    };
  };

  // Clips the region to the plot, and to the marker strip under it
  const clipStyle = {
    left: area.left,
    top: area.top,
    width: area.width,
    height: area.height + markerHeight,
  };

  const region = isInView ? (
    <div className={styles.clip} style={clipStyle}>
      <div
        className={cx(styles.region, isActive && styles.regionActive)}
        style={{
          left: left - area.left,
          width: right - left,
          height: area.height,
        }}
      >
        {isStartVisible && (
          <div className={cx(styles.edge, styles.startEdge)} />
        )}
        {isEndVisible && <div className={cx(styles.edge, styles.endEdge)} />}
      </div>
      <div
        className={styles.marker}
        style={{
          left: left - area.left,
          width: right - left,
          top: area.height,
        }}
      />
      {isStartVisible && (
        <div
          {...handleProps('resize-start')}
          className={cx(
            styles.handle,
            hover === 'resize-start' && styles.handleActive,
          )}
          style={{ left: left - area.left, top: area.height / 2 }}
        />
      )}
      {isEndVisible && (
        <div
          {...handleProps('resize-end')}
          className={cx(
            styles.handle,
            hover === 'resize-end' && styles.handleActive,
          )}
          style={{
            left: right - area.left - handleWidth,
            top: area.height / 2,
          }}
        />
      )}
    </div>
  ) : null;

  const showLabel = isInView && (activeGesture !== null || hasKeyboardFocus);
  const labelX = clamp(
    (left + right) / 2,
    area.left + labelHalfWidth,
    plotRight - labelHalfWidth,
  );

  const offscreenSide = shown.to <= view.from ? 'left' : 'right';

  const overlay = (
    <>
      {showLabel && (
        <div
          className={styles.label}
          style={{ left: labelX, top: area.top + 4 }}
        >
          {formatSelection(shown, viewSpan, timeZone)}
        </div>
      )}
      {!overlaps(shown, view) && (
        <button
          type="button"
          className={styles.offscreen}
          style={{
            top: area.top + 4,
            ...(offscreenSide === 'left'
              ? { left: area.left + 4 }
              : { right: `calc(100% - ${plotRight - 4}px)` }),
          }}
          onClick={onShowSelection}
          title="The selected time range is outside the navigator. Click to show it."
        >
          {offscreenSide === 'left' && <Icon name="angle-left" size="sm" />}
          Selection
          {offscreenSide === 'right' && <Icon name="angle-right" size="sm" />}
        </button>
      )}
    </>
  );

  // The plot belongs to the panel, so the container's styles pick the cursor
  // from this attribute
  const cursor = activeGesture ?? hover;
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    container.dataset.selectionCursor = cursor ?? '';
    container.dataset.selectionDragging = String(activeGesture !== null);
  }, [containerRef, cursor, activeGesture]);

  return (
    <>
      <div className={cx(styles.layer, styles.underPanel)}>{region}</div>
      <div className={cx(styles.layer, styles.overPanel)}>{overlay}</div>
    </>
  );
}

function formatSelection(
  range: AbsoluteTimeRange,
  viewSpan: number,
  timeZone: string,
) {
  const day = 24 * 60 * 60 * 1000;
  let format = 'HH:mm:ss';

  if (viewSpan > day) {
    format = 'MMM D HH:mm';
  } else if (viewSpan > day / 24) {
    format = 'HH:mm';
  }

  const from = dateTimeFormat(range.from, { format, timeZone });
  const to = dateTimeFormat(range.to, { format, timeZone });
  const duration = intervalToAbbreviatedDurationString(
    { start: new Date(range.from), end: new Date(range.to) },
    viewSpan <= day,
  );

  return `${from} – ${to} (${duration})`;
}

const handleWidth = 6;
const handleHeight = 20;

const getStyles = (theme: GrafanaTheme2) => {
  const color = theme.visualization.getColorByName(DEFAULT_ANNOTATION_COLOR);

  return {
    layer: css({
      position: 'absolute',
      inset: 0,
      pointerEvents: 'none',
    }),
    underPanel: css({
      zIndex: 0,
    }),
    overPanel: css({
      zIndex: 2,
    }),
    clip: css({
      position: 'absolute',
      overflow: 'hidden',
      pointerEvents: 'none',
    }),
    region: css({
      position: 'absolute',
      top: 0,
      background: colorManipulator.alpha(color, 0.12),
      transition: 'background 150ms ease',
    }),
    regionActive: css({
      background: colorManipulator.alpha(color, 0.2),
    }),
    // Dashed like the edges Grafana draws for a region annotation
    edge: css({
      position: 'absolute',
      top: 0,
      bottom: 0,
      borderLeft: `2px dashed ${color}`,
    }),
    startEdge: css({
      left: 0,
    }),
    endEdge: css({
      right: 0,
    }),
    marker: css({
      position: 'absolute',
      height: markerHeight,
      background: color,
      borderRadius: theme.shape.radius.default,
    }),
    handle: css({
      position: 'absolute',
      width: handleWidth,
      height: handleHeight,
      marginTop: -handleHeight / 2,
      background: color,
      borderRadius: theme.shape.radius.default,
      opacity: 0.7,
      transition: 'opacity 150ms ease',
      '&:focus-visible': {
        opacity: 1,
        outline: `2px solid ${theme.colors.primary.border}`,
        outlineOffset: 2,
      },
    }),
    handleActive: css({
      opacity: 1,
    }),
    label: css({
      position: 'absolute',
      transform: 'translateX(-50%)',
      padding: theme.spacing(0.25, 1),
      background: theme.colors.background.elevated,
      border: `1px solid ${theme.colors.border.weak}`,
      borderRadius: theme.shape.radius.default,
      boxShadow: theme.shadows.z2,
      color: theme.colors.text.primary,
      fontSize: theme.typography.bodySmall.fontSize,
      whiteSpace: 'nowrap',
      pointerEvents: 'none',
    }),
    offscreen: css({
      position: 'absolute',
      display: 'flex',
      alignItems: 'center',
      gap: theme.spacing(0.5),
      padding: theme.spacing(0.25, 1),
      background: colorManipulator.alpha(color, 0.2),
      border: `1px solid ${color}`,
      borderRadius: theme.shape.radius.default,
      color: theme.colors.text.primary,
      fontSize: theme.typography.bodySmall.fontSize,
      cursor: 'pointer',
      pointerEvents: 'auto',
      '&:hover': {
        background: colorManipulator.alpha(color, 0.35),
      },
    }),
  };
};
