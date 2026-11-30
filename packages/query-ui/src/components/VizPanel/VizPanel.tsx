import { css } from '@emotion/css';
import { type ReactNode, type RefCallback, useMemo } from 'react';
import { useMeasure } from 'react-use';
import {
  LoadingState,
  type PanelData,
  type PanelMenuItem,
} from '@grafana/data';
import { PanelChrome, PanelContextProvider } from '@grafana/ui';

import type { VizConfig } from './PanelBuilders/types';
import { usePanelContextState } from './usePanelContextState';
import { useVizPanel } from './useVizPanel';
import { VizPanelMenu } from './VizPanelMenu';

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
  /** Rendered in the panel header, for example buttons. */
  actions?: ReactNode;
  /**
   * Items for the panel menu in the header. Pass a function to build the items
   * when the menu opens, for labels that change often.
   */
  menu?: PanelMenuItem[] | (() => PanelMenuItem[]);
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
  const panelMenu = usePanelMenu(props.menu);

  return (
    <div className={relativeWrapper}>
      <div ref={ref as RefCallback<HTMLDivElement>} className={absoluteWrapper}>
        {width > 0 && height > 0 && (
          <PanelContextProvider value={panelContext}>
            <PanelChrome
              title={title}
              description={getDescription}
              width={width}
              height={height}
              loadingState={isLoading ? LoadingState.Loading : undefined}
              actions={props.actions}
              // PanelChrome only allows showMenuAlways with `collapsible`, which
              // defaults to false
              collapsible={false}
              menu={panelMenu}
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
                      timeZone={'browser'}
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

// PanelChrome calls the returned function each time the menu opens, so a
// function `menu` builds fresh items. Memoized so PanelChrome gets the same
// function between renders.
function usePanelMenu(menu: VizPanelProps['menu']) {
  return useMemo(() => {
    if (!menu) {
      return undefined;
    }

    return () => (
      <VizPanelMenu items={typeof menu === 'function' ? menu() : menu} />
    );
  }, [menu]);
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
