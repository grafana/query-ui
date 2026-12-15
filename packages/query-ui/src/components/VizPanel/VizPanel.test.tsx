import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import type * as ReactUse from 'react-use';
import {
  createTheme,
  getDefaultTimeRange,
  LoadingState,
  type PanelData,
  PanelPlugin,
  type PanelProps,
  toDataFrame,
} from '@grafana/data';
import { getPluginImportUtils } from '@grafana/runtime';

import { TimeRangeContextProvider } from '../../time/TimeRangeContext';
import { DefineVariable } from '../../variables/DefineVariable';
import type { VizConfig } from './PanelBuilders/types';
import { VizPanel } from './VizPanel';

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
    statusMessage,
  }: {
    children: (width: number, height: number) => ReactNode;
    width: number;
    height: number;
    titleItems?: ReactNode;
    statusMessage?: string;
  }) => (
    <div>
      {titleItems}
      {statusMessage && <span role="status">{statusMessage}</span>}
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
vi.mock('react-use', async (importOriginal) => ({
  ...(await importOriginal<typeof ReactUse>()),
  useMeasure: () => [() => {}, { width: 400, height: 300 }],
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

function FakePanel({ data, replaceVariables }: PanelProps) {
  return (
    <div data-series-count={data.series.length}>
      {replaceVariables('Fake panel in $env')}
    </div>
  );
}

describe('VizPanel', () => {
  beforeEach(() => {
    vi.mocked(getPluginImportUtils).mockReturnValue({
      getPanelPluginFromCache: () => new PanelPlugin(FakePanel),
      importPanelPlugin: () => new Promise(() => {}),
    } as unknown as ReturnType<typeof getPluginImportUtils>);
  });

  afterEach(() => {
    cleanup();
  });

  it('renders the panel plugin component', () => {
    render(<VizPanel vizConfig={vizConfig} data={data} />, {
      wrapper: TimeRangeWrapper,
    });

    expect(screen.getByText(/^Fake panel in/)).toBeInTheDocument();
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

  it('should clear the header error when the query recovers', () => {
    const failed: PanelData = {
      ...data,
      state: LoadingState.Error,
      errors: [{ message: 'bad query' }],
    };
    const { rerender } = render(
      <VizPanel vizConfig={vizConfig} data={failed} />,
      { wrapper: TimeRangeWrapper },
    );

    expect(screen.getByRole('status')).toHaveTextContent('bad query');

    rerender(<VizPanel vizConfig={vizConfig} data={data} />);

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('should keep partial results visible alongside the error', () => {
    const partial: PanelData = {
      ...data,
      series: [toDataFrame({ fields: [{ name: 'A', values: [1] }] })],
      errors: [{ message: 'timeout' }],
    };

    render(<VizPanel vizConfig={vizConfig} data={partial} />, {
      wrapper: TimeRangeWrapper,
    });

    expect(screen.getByRole('status')).toHaveTextContent(/^timeout$/);
    expect(screen.getByText(/^Fake panel in/)).toHaveAttribute(
      'data-series-count',
      '1',
    );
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
