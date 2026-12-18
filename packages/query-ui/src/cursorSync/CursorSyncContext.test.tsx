import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { DashboardCursorSync } from '@grafana/data';

import { usePanelContextState } from '../components/VizPanel/usePanelContextState';
import { CursorSyncProvider } from './CursorSyncContext';

vi.mock('@grafana/runtime', () => ({
  getAppEvents: () => undefined,
}));

const panelArgs = {
  fieldConfig: { defaults: {}, overrides: [] },
  options: {},
  frames: [],
  onFieldConfigChange: () => {},
  onOptionsChange: () => {},
};

function usePanelContext() {
  return usePanelContextState(panelArgs);
}

/** Renders two panel contexts, each below its own wrapper. */
function renderTwoPanels(
  wrapFirst: (children: ReactNode) => ReactNode,
  wrapSecond: (children: ReactNode) => ReactNode,
) {
  const first = renderHook(usePanelContext, {
    wrapper: ({ children }) => wrapFirst(children),
  });
  const second = renderHook(usePanelContext, {
    wrapper: ({ children }) => wrapSecond(children),
  });
  return [first.result.current, second.result.current];
}

describe('CursorSyncProvider', () => {
  it('leaves sync off for panels outside a provider', () => {
    const { result } = renderHook(usePanelContext);

    expect(result.current.sync?.()).toBe(DashboardCursorSync.Off);
    expect(result.current.eventsScope).toBe('__global_');
  });

  it('defaults to crosshair sync', () => {
    const { result } = renderHook(usePanelContext, {
      wrapper: ({ children }) => (
        <CursorSyncProvider>{children}</CursorSyncProvider>
      ),
    });

    expect(result.current.sync?.()).toBe(DashboardCursorSync.Crosshair);
  });

  it('gives panels below one provider the same scope and bus', () => {
    const { result } = renderHook(
      () => [usePanelContext(), usePanelContext()],
      {
        wrapper: ({ children }) => (
          <CursorSyncProvider sync={DashboardCursorSync.Tooltip}>
            {children}
          </CursorSyncProvider>
        ),
      },
    );
    const [first, second] = result.current;

    expect(first.sync?.()).toBe(DashboardCursorSync.Tooltip);
    expect(first.eventsScope).toBe(second.eventsScope);
    expect(first.eventBus).toBe(second.eventBus);
  });

  it('keeps panels below separate providers apart', () => {
    const [first, second] = renderTwoPanels(
      (children) => <CursorSyncProvider>{children}</CursorSyncProvider>,
      (children) => <CursorSyncProvider>{children}</CursorSyncProvider>,
    );

    expect(first.eventsScope).not.toBe(second.eventsScope);
    expect(first.eventBus).not.toBe(second.eventBus);
  });

  it('joins separate providers that name the same scope', () => {
    const [first, second] = renderTwoPanels(
      (children) => (
        <CursorSyncProvider scope="cpu">{children}</CursorSyncProvider>
      ),
      (children) => (
        <CursorSyncProvider scope="cpu">{children}</CursorSyncProvider>
      ),
    );

    expect(first.eventsScope).toBe(second.eventsScope);
    expect(first.eventBus).toBe(second.eventBus);
  });

  it('keeps different named scopes apart', () => {
    const [first, second] = renderTwoPanels(
      (children) => (
        <CursorSyncProvider scope="cpu">{children}</CursorSyncProvider>
      ),
      (children) => (
        <CursorSyncProvider scope="memory">{children}</CursorSyncProvider>
      ),
    );

    expect(first.eventsScope).not.toBe(second.eventsScope);
    expect(first.eventBus).not.toBe(second.eventBus);
  });

  it('starts a new group in a nested provider', () => {
    const { result } = renderHook(usePanelContext, {
      wrapper: ({ children }) => (
        <CursorSyncProvider scope="outer">
          <CursorSyncProvider scope="inner" sync={DashboardCursorSync.Tooltip}>
            {children}
          </CursorSyncProvider>
        </CursorSyncProvider>
      ),
    });
    const outer = renderHook(usePanelContext, {
      wrapper: ({ children }) => (
        <CursorSyncProvider scope="outer">{children}</CursorSyncProvider>
      ),
    });

    expect(result.current.sync?.()).toBe(DashboardCursorSync.Tooltip);
    expect(result.current.eventsScope).not.toBe(
      outer.result.current.eventsScope,
    );
  });
});
