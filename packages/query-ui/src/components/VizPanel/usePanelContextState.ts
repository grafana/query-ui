import { useCallback, useMemo, useState } from 'react';
import {
  CoreApp,
  type DataFrame,
  DashboardCursorSync,
  EventBusSrv,
  type FieldConfigSource,
} from '@grafana/data';
import { getAppEvents } from '@grafana/runtime';
import type {
  PanelContext,
  SeriesVisibilityChangeMode,
  VizLegendOptions,
} from '@grafana/ui';

import { useCursorSync } from '../../cursorSync/CursorSyncContext';
import { changeSeriesColorConfigFactory } from './colorSeriesConfigFactory';
import { seriesVisibilityConfigFactory } from './seriesVisibilityConfigFactory';

export interface PanelContextStateOptions {
  /** The field config the panel renders with, defaults applied. */
  fieldConfig: FieldConfigSource;
  /** The options the panel renders with, defaults applied. */
  options: Record<string, unknown>;
  /** The frames after field overrides, used to resolve series names. */
  frames: DataFrame[];
  onFieldConfigChange: (update: FieldConfigSource, replace?: boolean) => void;
  onOptionsChange: (update: Record<string, unknown>, replace?: boolean) => void;
}

// Grafana sets app events on boot. A host without them, such as a standalone
// app or a test, gets one shared bus so panels still see each other's events.
const fallbackEventBus = new EventBusSrv();

// The events scope of panels outside a CursorSyncProvider, matching Scenes
const globalEventsScope = '__global_';

/**
 * Builds the PanelContext value for VizPanel. Legend interactions (series
 * color, series visibility, legend sort) change the panel's field config or
 * options through the callbacks from useVizPanel. Cursor sync comes from the
 * nearest CursorSyncProvider, and is off without one.
 */
export function usePanelContextState({
  fieldConfig,
  options,
  frames,
  onFieldConfigChange,
  onOptionsChange,
}: PanelContextStateOptions): PanelContext {
  const [instanceState, setInstanceState] = useState<unknown>();

  const onSeriesColorChange = useCallback(
    (label: string, color: string) => {
      onFieldConfigChange(
        changeSeriesColorConfigFactory(label, color, fieldConfig),
      );
    },
    [fieldConfig, onFieldConfigChange],
  );

  const onToggleSeriesVisibility = useCallback(
    (label: string | string[] | null, mode: SeriesVisibilityChangeMode) => {
      onFieldConfigChange(
        seriesVisibilityConfigFactory(label, mode, fieldConfig, frames),
        true,
      );
    },
    [fieldConfig, frames, onFieldConfigChange],
  );

  const onToggleLegendSort = useCallback(
    (sortKey: string) => {
      const legendOptions = options.legend as VizLegendOptions | undefined;

      // Panels without legend options have nothing to sort
      if (!legendOptions) {
        return;
      }

      let sortDesc = legendOptions.sortDesc;
      let sortBy = legendOptions.sortBy;
      if (sortKey !== sortBy) {
        sortDesc = undefined;
      }

      // A third click on an ascending column turns sorting off
      if (sortDesc === false) {
        sortBy = undefined;
        sortDesc = undefined;
      } else {
        sortDesc = !sortDesc;
        sortBy = sortKey;
      }

      onOptionsChange(
        { ...options, legend: { ...legendOptions, sortBy, sortDesc } },
        true,
      );
    },
    [options, onOptionsChange],
  );

  const cursorSync = useCursorSync();
  const eventBus = cursorSync?.eventBus ?? getAppEvents() ?? fallbackEventBus;
  const eventsScope = cursorSync?.eventsScope ?? globalEventsScope;
  const syncMode = cursorSync?.sync ?? DashboardCursorSync.Off;

  return useMemo(
    () => ({
      eventsScope,
      eventBus,
      app: CoreApp.Unknown,
      sync: () => syncMode,
      onSeriesColorChange,
      onToggleSeriesVisibility,
      onToggleLegendSort,
      instanceState,
      onInstanceStateChange: setInstanceState,
    }),
    [
      eventsScope,
      eventBus,
      syncMode,
      onSeriesColorChange,
      onToggleSeriesVisibility,
      onToggleLegendSort,
      instanceState,
    ],
  );
}
