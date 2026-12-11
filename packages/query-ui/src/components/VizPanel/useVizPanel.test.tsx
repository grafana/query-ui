import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import {
  createTheme,
  displayNameOverrideProcessor,
  type FieldConfigPropertyItem,
  type FieldConfigSource,
  FieldType,
  getDefaultTimeRange,
  LoadingState,
  type PanelData,
  PanelPlugin,
  standardFieldConfigEditorRegistry,
  toDataFrame,
} from '@grafana/data';
import { getPluginImportUtils } from '@grafana/runtime';

import { TimeRangeContextProvider } from '../../time/TimeRangeContext';
import { UrlStateProvider } from '../../url/UrlStateContext';
import { DefineVariable } from '../../variables/DefineVariable';
import type { VizConfig } from './PanelBuilders/types';
import { useVizPanel } from './useVizPanel';

// The real module drags @grafana/ui into jsdom
vi.mock('@grafana/runtime', () => ({
  config: { theme2: createTheme() },
  getPluginImportUtils: vi.fn(),
}));

const vizConfig = {
  pluginId: 'timeseries',
  options: {},
  fieldConfig: { defaults: {}, overrides: [] },
} as unknown as VizConfig;

function panelData(state: LoadingState): PanelData {
  return { state, series: [], timeRange: getDefaultTimeRange() };
}

// useVizPanel requires a time range provider above it
function TimeRangeWrapper({ children }: { children: ReactNode }) {
  return (
    <TimeRangeContextProvider initFrom="now-6h" initTo="now" timeZone="utc">
      {children}
    </TimeRangeContextProvider>
  );
}

/**
 * Registers a standard field option, the way Grafana does on boot. Without it
 * the plugin defaults strip the option from the field config. Registering
 * twice throws, so an option that is already there is left alone.
 */
function registerFieldOption(item: Partial<FieldConfigPropertyItem>) {
  if (!standardFieldConfigEditorRegistry.getIfExists(item.id)) {
    standardFieldConfigEditorRegistry.register({
      shouldApply: () => true,
      ...item,
    } as FieldConfigPropertyItem);
  }
}

function registerLinksOption() {
  registerFieldOption({
    id: 'links',
    path: 'links',
    name: 'Data links',
    process: (value: unknown) => value,
  });
}

function mockPlugin(cached: PanelPlugin | undefined) {
  vi.mocked(getPluginImportUtils).mockReturnValue({
    getPanelPluginFromCache: () => cached,
    // Never resolves, so the plugin stays unloaded for the whole test
    importPanelPlugin: () => new Promise(() => {}),
  } as unknown as ReturnType<typeof getPluginImportUtils>);
}

describe('useVizPanel isLoading', () => {
  beforeEach(() => {
    mockPlugin(new PanelPlugin(() => null));
  });

  it('is true while the query is loading', () => {
    const { result } = renderHook(
      () => useVizPanel({ vizConfig, data: panelData(LoadingState.Loading) }),
      { wrapper: TimeRangeWrapper },
    );

    expect(result.current.isLoading).toBe(true);
  });

  it('is true before any data has arrived', () => {
    const { result } = renderHook(
      () => useVizPanel({ vizConfig, data: undefined }),
      { wrapper: TimeRangeWrapper },
    );

    expect(result.current.isLoading).toBe(true);
  });

  it('is false once the query is done', () => {
    const { result } = renderHook(
      () => useVizPanel({ vizConfig, data: panelData(LoadingState.Done) }),
      { wrapper: TimeRangeWrapper },
    );

    expect(result.current.isLoading).toBe(false);
  });

  it('switches from true to false when the query finishes', () => {
    const { result, rerender } = renderHook(
      ({ data }: { data?: PanelData }) => useVizPanel({ vizConfig, data }),
      {
        wrapper: TimeRangeWrapper,
        initialProps: { data: panelData(LoadingState.Loading) },
      },
    );

    expect(result.current.isLoading).toBe(true);

    rerender({ data: panelData(LoadingState.Done) });

    expect(result.current.isLoading).toBe(false);
  });

  it('is true while the plugin is importing, even with finished data', () => {
    mockPlugin(undefined);

    const { result } = renderHook(
      () => useVizPanel({ vizConfig, data: panelData(LoadingState.Done) }),
      { wrapper: TimeRangeWrapper },
    );

    expect(result.current.isLoading).toBe(true);
  });
});

describe('useVizPanel onFieldConfigChange', () => {
  // No plugin, so the hook returns the field config without plugin defaults
  beforeEach(() => {
    mockPlugin(undefined);
  });

  function makeVizConfig(unit: string): VizConfig {
    return {
      ...vizConfig,
      fieldConfig: { defaults: { unit }, overrides: [] },
    } as VizConfig;
  }

  it('merges a change into the current field config', () => {
    const config = makeVizConfig('short');
    const { result } = renderHook(() => useVizPanel({ vizConfig: config }), {
      wrapper: TimeRangeWrapper,
    });

    act(() => {
      result.current.onFieldConfigChange({
        defaults: { decimals: 2 },
        overrides: [],
      });
    });

    expect(result.current.fieldConfig.defaults).toEqual({
      unit: 'short',
      decimals: 2,
    });
  });

  it('replaces the field config when replace is true', () => {
    const config = makeVizConfig('short');
    const { result } = renderHook(() => useVizPanel({ vizConfig: config }), {
      wrapper: TimeRangeWrapper,
    });

    act(() => {
      result.current.onFieldConfigChange(
        { defaults: { decimals: 2 }, overrides: [] },
        true,
      );
    });

    expect(result.current.fieldConfig.defaults).toEqual({ decimals: 2 });
  });

  it('keeps the change across re-renders with the same vizConfig', () => {
    const config = makeVizConfig('short');
    const { result, rerender } = renderHook(
      ({ vizConfig }: { vizConfig: VizConfig }) => useVizPanel({ vizConfig }),
      { wrapper: TimeRangeWrapper, initialProps: { vizConfig: config } },
    );

    act(() => {
      result.current.onFieldConfigChange(
        { defaults: { unit: 'bytes' }, overrides: [] },
        true,
      );
    });
    rerender({ vizConfig: config });

    expect(result.current.fieldConfig.defaults.unit).toBe('bytes');
  });

  it('discards the change when a new vizConfig arrives', () => {
    const { result, rerender } = renderHook(
      ({ vizConfig }: { vizConfig: VizConfig }) => useVizPanel({ vizConfig }),
      {
        wrapper: TimeRangeWrapper,
        initialProps: { vizConfig: makeVizConfig('short') },
      },
    );

    act(() => {
      result.current.onFieldConfigChange(
        { defaults: { unit: 'bytes' }, overrides: [] },
        true,
      );
    });
    rerender({ vizConfig: makeVizConfig('percent') });

    expect(result.current.fieldConfig.defaults.unit).toBe('percent');
  });
});

describe('useVizPanel title and description', () => {
  beforeEach(() => {
    mockPlugin(new PanelPlugin(() => null));
  });

  function wrapper({ children }: { children: ReactNode }) {
    return (
      <TimeRangeWrapper>
        <DefineVariable name="env" value={{ value: 'prod', label: 'Prod' }}>
          {children}
        </DefineVariable>
      </TimeRangeWrapper>
    );
  }

  it('interpolates variables in the title', () => {
    const { result } = renderHook(
      () => useVizPanel({ vizConfig, title: 'Requests in $env' }),
      { wrapper },
    );

    expect(result.current.title).toBe('Requests in prod');
  });

  it('renders the description as markdown with variables interpolated', () => {
    const { result } = renderHook(
      () => useVizPanel({ vizConfig, description: '**Env** is ${env}' }),
      { wrapper },
    );

    expect(result.current.getDescription?.()).toBe(
      '<p><strong>Env</strong> is prod</p>\n',
    );
  });

  it('interpolates variables in field config data links', () => {
    registerLinksOption();
    mockPlugin(new PanelPlugin(() => null).useFieldConfig());

    const config = {
      ...vizConfig,
      fieldConfig: {
        defaults: { links: [{ title: 'Logs in $env', url: '' }] },
        overrides: [],
      },
    } as VizConfig;
    const data: PanelData = {
      ...panelData(LoadingState.Done),
      series: [
        toDataFrame({
          fields: [{ name: 'A', type: FieldType.number, values: [1] }],
        }),
      ],
    };

    const { result } = renderHook(
      () => useVizPanel({ vizConfig: config, data }),
      { wrapper },
    );

    const [field] = result.current.panelData.series[0].fields;
    const [link] = field.getLinks?.({ valueRowIndex: 0 }) ?? [];
    expect(link?.title).toBe('Logs in prod');
  });

  it('returns no description getter when no description is set', () => {
    const { result } = renderHook(() => useVizPanel({ vizConfig }), {
      wrapper: TimeRangeWrapper,
    });

    expect(result.current.getDescription).toBeUndefined();
  });
});

describe('useVizPanel applied frames', () => {
  const data: PanelData = {
    ...panelData(LoadingState.Done),
    series: [
      toDataFrame({
        fields: [{ name: 'cpu', type: FieldType.number, values: [1] }],
      }),
    ],
  };

  beforeEach(() => {
    registerLinksOption();
    registerFieldOption({
      id: 'displayName',
      path: 'displayName',
      name: 'Display name',
      process: displayNameOverrideProcessor,
      settings: { expandTemplateVars: true },
    });
    mockPlugin(new PanelPlugin(() => null).useFieldConfig());
  });

  function routerWrapper({ children }: { children: ReactNode }) {
    return (
      <MemoryRouter initialEntries={['/my-page?from=now-6h&to=now']}>
        <UrlStateProvider>
          <TimeRangeWrapper>{children}</TimeRangeWrapper>
        </UrlStateProvider>
      </MemoryRouter>
    );
  }

  // The data stays the same, so only the URL can give the panel new frames
  function renderPanel(fieldConfig: FieldConfigSource) {
    const config = { ...vizConfig, fieldConfig } as VizConfig;

    return renderHook(
      () => ({
        panel: useVizPanel({ vizConfig: config, data }),
        navigate: useNavigate(),
      }),
      { wrapper: routerWrapper },
    );
  }

  it.each([
    ['a query parameter nothing reads', '/my-page?from=now-6h&to=now&to2=now'],
    ['the time range', '/my-page?from=now-1h&to=now'],
  ])('keeps the frames when %s changes', (_change, url) => {
    const { result } = renderPanel({
      defaults: { displayName: 'CPU' },
      overrides: [],
    });
    const { series } = result.current.panel.panelData;
    const { replaceVariables } = result.current.panel;

    act(() => result.current.navigate(url));

    // The change reached the panel, and its frames stayed as they were
    expect(result.current.panel.replaceVariables).not.toBe(replaceVariables);
    expect(result.current.panel.panelData.series).toBe(series);
  });

  it('applies the field config again when what ${__url} gives changes', () => {
    const { result } = renderPanel({
      defaults: { displayName: 'CPU on ${__url.path}' },
      overrides: [],
    });
    const displayName = () =>
      result.current.panel.panelData.series[0].fields[0].config.displayName;

    expect(displayName()).toBe('CPU on /my-page');

    act(() => result.current.navigate('/other-page?from=now-6h&to=now'));

    expect(displayName()).toBe('CPU on /other-page');
  });

  it('keeps the frames when the URL changes in a part ${__url} leaves out', () => {
    const { result } = renderPanel({
      defaults: { displayName: 'CPU on ${__url.path}' },
      overrides: [],
    });
    const { series } = result.current.panel.panelData;

    act(() => result.current.navigate('/my-page?from=now-6h&to=now&to2=now'));

    expect(result.current.panel.panelData.series).toBe(series);
  });

  it('gives data links the new URL', () => {
    const { result } = renderPanel({
      defaults: { links: [{ title: 'Back to ${__url}', url: '' }] },
      overrides: [],
    });

    act(() =>
      result.current.navigate('/my-page?from=now-6h&to=now&var-env=dev'),
    );

    const [field] = result.current.panel.panelData.series[0].fields;
    const [link] = field.getLinks?.({ valueRowIndex: 0 }) ?? [];
    expect(link?.title).toBe('Back to /my-page?from=now-6h&to=now&var-env=dev');
  });
});

describe('useVizPanel structureRev', () => {
  beforeEach(() => {
    registerFieldOption({
      id: 'displayName',
      path: 'displayName',
      name: 'Display name',
      process: displayNameOverrideProcessor,
      settings: { expandTemplateVars: true },
    });
    mockPlugin(new PanelPlugin(() => null).useFieldConfig());
  });

  function dataWith(...fields: Array<{ name: string; values: number[] }>) {
    return {
      ...panelData(LoadingState.Done),
      series: [
        toDataFrame({
          fields: fields.map((field) => ({ ...field, type: FieldType.number })),
        }),
      ],
    };
  }

  function configWith(displayName: string) {
    return {
      ...vizConfig,
      fieldConfig: { defaults: { displayName }, overrides: [] },
    } as VizConfig;
  }

  // Only the panel data, typed as PanelData so structureRev can be read
  // without first ruling out the branch for missing data
  function renderPanel(data: PanelData, config = configWith('CPU')) {
    return renderHook(
      (props: { data: PanelData; vizConfig: VizConfig }): PanelData =>
        useVizPanel(props).panelData,
      { wrapper: TimeRangeWrapper, initialProps: { data, vizConfig: config } },
    );
  }

  it('keeps the structureRev when new values come in the same fields', () => {
    const { result, rerender } = renderPanel(
      dataWith({ name: 'cpu', values: [1] }),
    );
    const { series, structureRev } = result.current;

    rerender({
      data: dataWith({ name: 'cpu', values: [2] }),
      vizConfig: configWith('CPU'),
    });

    // GraphNG builds a new plot when there is no structureRev
    expect(structureRev).toBeGreaterThan(0);
    expect(result.current.series).not.toBe(series);
    expect(result.current.structureRev).toBe(structureRev);
  });

  it('raises the structureRev when a field is added', () => {
    const config = configWith('CPU');
    const { result, rerender } = renderPanel(
      dataWith({ name: 'cpu', values: [1] }),
      config,
    );
    const { structureRev = 0 } = result.current;

    rerender({
      data: dataWith(
        { name: 'cpu', values: [1] },
        { name: 'memory', values: [1] },
      ),
      vizConfig: config,
    });

    expect(result.current.structureRev).toBe(structureRev + 1);
  });

  it('raises the structureRev when the field config changes', () => {
    const data = dataWith({ name: 'cpu', values: [1] });
    const { result, rerender } = renderPanel(data);
    const { structureRev = 0 } = result.current;

    rerender({ data, vizConfig: configWith('Processor') });

    expect(result.current.structureRev).toBe(structureRev + 1);
  });
});
