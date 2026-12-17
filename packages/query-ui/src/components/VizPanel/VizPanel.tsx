import { css } from '@emotion/css';
import type { ReactElement, ReactNode, RefCallback } from 'react';
import { useMeasure } from 'react-use';
import { LoadingState, type PanelData } from '@grafana/data';
import { PanelChrome, PanelContextProvider } from '@grafana/ui';

import { getPanelErrorMessage } from './getPanelErrorMessage';
import type { VizConfig } from './PanelBuilders/types';
import { usePanelContextState } from './usePanelContextState';
import { useVizPanel } from './useVizPanel';

export interface VizPanelProps {
  /** Panel title. Variables like `$var` are interpolated. */
  title?: string;
  /**
   * Shown in a tooltip from the info icon in the panel header. Supports
   * markdown, and variables like `$var` are interpolated.
   */
  description?: string;
  vizConfig: VizConfig;
  data?: PanelData;
  /** Content beside the title, such as a status badge or a related button. */
  titleItems?: ReactNode;
  /** Controls at the right end of the panel header. */
  actions?: ReactNode;
  /**
   * Pass a `Menu` from `@grafana/ui`, for example `menu={<Menu>…</Menu>}`.
   * To build the menu each time it opens, pass `menu={() => <Menu>…</Menu>}`.
   * If the menu needs hooks, use them in a component that renders the menu,
   * not in the callback.
   */
  menu?: ReactElement | (() => ReactElement);
  /** Shows the menu button all the time, not only on hover. Needs `menu`. */
  showMenuAlways?: boolean;
}

export function VizPanel(props: VizPanelProps) {
  const {
    title,
    getDescription,
    plugin,
    isLoading,
    fieldConfig,
    panelOptions,
    panelData,
    timeZone,
    onChangeTimeRange,
    onCancelQuery,
    onFieldConfigChange,
    onOptionsChange,
    replaceVariables,
  } = useVizPanel(props);

  const panelContext = usePanelContextState({
    fieldConfig,
    options: panelOptions,
    frames: panelData.series,
    onFieldConfigChange,
    onOptionsChange,
  });

  const [ref, { width, height }] = useMeasure<HTMLDivElement>();

  return (
    <div className={relativeWrapper}>
      <div ref={ref as RefCallback<HTMLDivElement>} className={absoluteWrapper}>
        {width > 0 && height > 0 && (
          <PanelContextProvider value={panelContext}>
            <PanelChrome
              title={title}
              titleItems={props.titleItems}
              description={getDescription}
              width={width}
              height={height}
              loadingState={isLoading ? LoadingState.Loading : undefined}
              statusMessage={getPanelErrorMessage(panelData)}
              actions={props.actions}
              // PanelChrome only allows showMenuAlways with `collapsible`, which
              // defaults to false
              collapsible={false}
              menu={props.menu}
              showMenuAlways={props.showMenuAlways}
              onCancelQuery={onCancelQuery}
            >
              {(innerWidth, innerHeight) => (
                <>
                  {plugin?.panel && (
                    <plugin.panel
                      id={1}
                      title={title}
                      options={panelOptions}
                      data={panelData}
                      timeZone={timeZone}
                      width={innerWidth}
                      height={innerHeight}
                      renderCounter={0}
                      timeRange={panelData.timeRange}
                      fieldConfig={fieldConfig}
                      transparent={false}
                      onFieldConfigChange={onFieldConfigChange}
                      onOptionsChange={onOptionsChange}
                      replaceVariables={replaceVariables}
                      onChangeTimeRange={onChangeTimeRange}
                      eventBus={panelContext.eventBus}
                    />
                  )}
                </>
              )}
            </PanelChrome>
          </PanelContextProvider>
        )}
      </div>
    </div>
  );
}

const relativeWrapper = css({
  position: 'relative',
  width: '100%',
  height: '100%',
});

// The absolute wrapper lets the panel shrink again after useMeasure has
// reported a larger width; without it PanelChrome's measured width becomes
// a min-content floor. See grafana/scenes VizPanelRenderer for the same fix.
const absoluteWrapper = css({
  position: 'absolute',
  width: '100%',
  height: '100%',
});
