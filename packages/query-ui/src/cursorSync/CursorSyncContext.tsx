import {
  createContext,
  type ReactNode,
  useContext,
  useId,
  useMemo,
  useState,
} from 'react';
import { DashboardCursorSync, type EventBus, EventBusSrv } from '@grafana/data';

export interface CursorSyncContextValue {
  /** How panels in this group share the cursor. */
  sync: DashboardCursorSync;
  /**
   * The group's key. Grafana's time series panels pass it to uPlot as the
   * cursor sync key, so only panels with the same key share a cursor.
   */
  eventsScope: string;
  /** Carries hover events between the group's panels that don't use uPlot. */
  eventBus: EventBus;
}

export const CursorSyncContext = createContext<CursorSyncContextValue | null>(
  null,
);

export interface CursorSyncProviderProps {
  /**
   * `Crosshair` shows the hovered time on every panel in the group.
   * `Tooltip` also opens each panel's tooltip. `Off` turns sync off.
   * @default DashboardCursorSync.Crosshair
   */
  sync?: DashboardCursorSync;
  /**
   * Name of the sync group. Providers with the same scope form one group,
   * wherever they are in the tree. Without a scope, the provider's panels
   * form a group of their own.
   */
  scope?: string;
  children: ReactNode;
}

// Named scopes share one bus across providers, so it lives outside React
const namedScopeBuses = new Map<string, EventBus>();

function getNamedScopeBus(scope: string): EventBus {
  let bus = namedScopeBuses.get(scope);
  if (!bus) {
    bus = new EventBusSrv();
    namedScopeBuses.set(scope, bus);
  }
  return bus;
}

/**
 * Shares the cursor (crosshair or tooltip) between the VizPanels below it.
 * Panels below another provider, or below none, don't share it. A nested
 * provider starts a new group.
 */
export function CursorSyncProvider({
  sync = DashboardCursorSync.Crosshair,
  scope,
  children,
}: CursorSyncProviderProps) {
  const id = useId();
  const [ownBus] = useState<EventBus>(() => new EventBusSrv());

  const value = useMemo<CursorSyncContextValue>(
    () =>
      scope === undefined
        ? { sync, eventsScope: `__cursor_sync_${id}`, eventBus: ownBus }
        : {
            sync,
            eventsScope: `__cursor_sync_scope_${scope}`,
            eventBus: getNamedScopeBus(scope),
          },
    [sync, scope, id, ownBus],
  );

  return (
    <CursorSyncContext.Provider value={value}>
      {children}
    </CursorSyncContext.Provider>
  );
}

/** The nearest cursor sync group, or null when no provider is above. */
export function useCursorSync(): CursorSyncContextValue | null {
  return useContext(CursorSyncContext);
}
