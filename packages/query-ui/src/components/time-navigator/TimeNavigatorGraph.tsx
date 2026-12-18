import { css } from '@emotion/css';
import { type RefCallback, useCallback, useMemo, useRef } from 'react';
import { useMeasure } from 'react-use';
import type { AbsoluteTimeRange, TimeRange } from '@grafana/data';
import { PanelContextProvider, useStyles2 } from '@grafana/ui';

import { usePanelContextState } from '../VizPanel/usePanelContextState';
import type { useVizPanel } from '../VizPanel/useVizPanel';
import {
  isDragSelect,
  type SelectionColor,
  toAbsoluteRange,
} from './timeNavigatorModel';
import { TimeNavigatorSelection } from './TimeNavigatorSelection';
import { usePlotArea } from './usePlotArea';

export interface TimeNavigatorGraphProps {
  /** The panel plugin, its config and its data, from `useVizPanel`. */
  panel: ReturnType<typeof useVizPanel>;
  /** The navigator's own time range, which the graph shows. */
  view: TimeRange;
  /** The time range the navigator selects. */
  selection: AbsoluteTimeRange;
  selectionColor?: SelectionColor;
  timeZone: string;
  height: number;
  onSelect: (range: AbsoluteTimeRange) => void;
  onChangeView: (range: AbsoluteTimeRange) => void;
  onShowSelection: () => void;
}

/**
 * The navigator's graph: the time series panel plugin with the selection drawn
 * on its plot. The navigator draws the panel chrome around it.
 */
export function TimeNavigatorGraph({
  panel,
  view,
  selection,
  selectionColor,
  timeZone,
  height,
  onSelect,
  onChangeView,
  onShowSelection,
}: TimeNavigatorGraphProps) {
  const styles = useStyles2(getStyles);
  const {
    plugin,
    fieldConfig,
    panelOptions,
    panelData,
    onFieldConfigChange,
    onOptionsChange,
    replaceVariables,
  } = panel;

  const panelContext = usePanelContextState({
    fieldConfig,
    options: panelOptions,
    frames: panelData.series,
    onFieldConfigChange,
    onOptionsChange,
  });

  const containerRef = useRef<HTMLDivElement>(null);
  const [measureRef, { width }] = useMeasure<HTMLDivElement>();
  const area = usePlotArea(containerRef);
  const viewRange = useMemo(() => toAbsoluteRange(view), [view]);

  // The panel draws the navigator's range rather than the one its data came
  // from, so a pan or zoom moves the axis at once, as a dashboard panel does,
  // and the selection never lags behind the plot
  const data = useMemo(
    () => ({ ...panelData, timeRange: view }),
    [panelData, view],
  );

  // The panel reports a drag-select as a zoom. Here it selects instead, and
  // the panel's other range changes (x-axis pan, double-click zoom out, zoom
  // to data) move the navigator's own range.
  const onPanelTimeRangeChange = useCallback(
    (range: AbsoluteTimeRange) => {
      if (isDragSelect(range, viewRange)) {
        onSelect(range);
      } else {
        onChangeView(range);
      }
    },
    [viewRange, onSelect, onChangeView],
  );

  return (
    <div ref={containerRef} className={styles.container} style={{ height }}>
      {area && (
        <TimeNavigatorSelection
          containerRef={containerRef}
          area={area}
          view={viewRange}
          selection={selection}
          selectionColor={selectionColor}
          timeZone={timeZone}
          onChange={onSelect}
          onShowSelection={onShowSelection}
        />
      )}
      <div
        ref={measureRef as RefCallback<HTMLDivElement>}
        className={styles.panel}
      >
        {width > 0 && plugin?.panel && (
          <PanelContextProvider value={panelContext}>
            <plugin.panel
              id={1}
              title=""
              options={panelOptions}
              data={data}
              timeZone={timeZone}
              width={width}
              height={height}
              renderCounter={0}
              timeRange={view}
              fieldConfig={fieldConfig}
              transparent={true}
              onFieldConfigChange={onFieldConfigChange}
              onOptionsChange={onOptionsChange}
              replaceVariables={replaceVariables}
              onChangeTimeRange={onPanelTimeRangeChange}
              eventBus={panelContext.eventBus}
            />
          </PanelContextProvider>
        )}
      </div>
    </div>
  );
}

const getStyles = () => ({
  container: css({
    position: 'relative',
    // Keeps the z-index of the selection layers inside the graph
    isolation: 'isolate',
    '&[data-selection-cursor="move"] .u-over': {
      cursor: 'grab',
    },
    '&[data-selection-cursor="move"][data-selection-dragging="true"] .u-over': {
      cursor: 'grabbing',
    },
    '&[data-selection-cursor^="resize"] .u-over': {
      cursor: 'ew-resize',
    },
  }),
  // Absolute, so the panel can shrink again after the graph has been wider.
  // See the same wrapper in VizPanel.
  panel: css({
    position: 'absolute',
    inset: 0,
    zIndex: 1,
  }),
});
