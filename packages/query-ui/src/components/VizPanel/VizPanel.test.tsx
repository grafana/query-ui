import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import {
  createTheme,
  getDefaultTimeRange,
  getTimeZone,
  LoadingState,
  type PanelData,
  PanelPlugin,
  type PanelProps,
} from '@grafana/data';
import { getPluginImportUtils } from '@grafana/runtime';

import { TimeRangeContextProvider } from '../../time/TimeRangeContext';
import { DefineVariable } from '../../variables/DefineVariable';
import type { VizConfig } from './PanelBuilders/types';
import { VizPanel } from './VizPanel';

vi.mock(import('@grafana/data'), async (importOriginal) => {
  const original = await importOriginal();
  return { ...original, getTimeZone: vi.fn(original.getTimeZone) };
});

vi.mock('@grafana/runtime', () => ({
  config: { theme2: createTheme() },
  getAppEvents: () => undefined,
  getPluginImportUtils: vi.fn(),
}));

// The real module imports uPlot's CSS, which jsdom can't load
vi.mock('@grafana/ui', () => ({
  PanelChrome: ({
    children,
    width,
    height,
    titleItems,
  }: {
    children: (width: number, height: number) => ReactNode;
    width: number;
    height: number;
    titleItems?: ReactNode;
  }) => (
    <div>
      {titleItems}
      {children(width, height)}
    </div>
  ),
  PanelContextProvider: ({ children }: { children: ReactNode }) => children,
  SeriesVisibilityChangeMode: {
    ToggleSelection: 'select',
    AppendToSelection: 'append',
    SetExactly: 'setExactly',
  },
}));

// jsdom has no layout, so the real hook measures 0x0 and renders no panel
vi.mock(import('react-use'), async (importOriginal) => ({
  ...(await importOriginal()),
  useMeasure: () => [() => {}, new DOMRect(0, 0, 400, 300)],
}));

const vizConfig = {
  pluginId: 'fake-panel',
  options: {},
  fieldConfig: { defaults: {}, overrides: [] },
} as unknown as VizConfig;

const data: PanelData = {
  state: LoadingState.Done,
  series: [],
  timeRange: getDefaultTimeRange(),
};

// VizPanel requires a time range provider above it
function TimeRangeWrapper({ children }: { children: ReactNode }) {
  return (
    <TimeRangeContextProvider initFrom="now-6h" initTo="now" timeZone="utc">
      {children}
    </TimeRangeContextProvider>
  );
}

function FakePanel({ replaceVariables, timeZone }: PanelProps) {
  return (
    <>
      <div>{replaceVariables('Fake panel in $env')}</div>
      <div>zone: {timeZone}</div>
    </>
  );
}

describe('VizPanel', () => {
  beforeEach(() => {
    vi.mocked(getTimeZone).mockReturnValue('Europe/Oslo');
    vi.mocked(getPluginImportUtils).mockReturnValue({
      getPanelPluginFromCache: () => new PanelPlugin(FakePanel),
      importPanelPlugin: () => new Promise(() => {}),
    } as unknown as ReturnType<typeof getPluginImportUtils>);
  });

  afterEach(() => {
    cleanup();
    vi.mocked(getTimeZone).mockReset();
  });

  it('renders the panel plugin component', () => {
    render(<VizPanel vizConfig={vizConfig} data={data} />, {
      wrapper: TimeRangeWrapper,
    });

    expect(screen.getByText(/^Fake panel in/)).toBeInTheDocument();
  });

  it('should use the explicit zone and then the profile default', () => {
    const panel = <VizPanel vizConfig={vizConfig} data={data} />;

    const { rerender } = render(
      <TimeRangeContextProvider timeZone="utc">
        {panel}
      </TimeRangeContextProvider>,
    );

    expect(screen.getByText('zone: utc')).toBeInTheDocument();

    rerender(<TimeRangeContextProvider>{panel}</TimeRangeContextProvider>);

    expect(screen.getByText('zone: Europe/Oslo')).toBeInTheDocument();
  });

  it('should pass title items to the panel header', () => {
    render(
      <VizPanel
        vizConfig={vizConfig}
        data={data}
        titleItems={<button type="button">Histogram analysis</button>}
      />,
      { wrapper: TimeRangeWrapper },
    );

    expect(
      screen.getByRole('button', { name: 'Histogram analysis' }),
    ).toBeInTheDocument();
  });

  it('interpolates variables through replaceVariables', () => {
    render(
      <DefineVariable name="env" value={{ value: 'prod', label: 'Prod' }}>
        <VizPanel vizConfig={vizConfig} data={data} />
      </DefineVariable>,
      { wrapper: TimeRangeWrapper },
    );

    expect(screen.getByText('Fake panel in prod')).toBeInTheDocument();
  });
});
