import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type * as ReactUse from 'react-use';
import {
  createTheme,
  type GrafanaTheme2,
  LoadingState,
  type PanelData,
  PanelPlugin,
  type PanelProps,
  rangeUtil,
  type TimeRange,
  toDataFrame,
} from '@grafana/data';
import { getPluginImportUtils } from '@grafana/runtime';

import { CacheProvider } from '../../caching/CacheContext';
import { useTimeRange } from '../../hooks/useTimeRange';
import { TimeRangeContextProvider } from '../../time/TimeRangeContext';
import { TimeNavigator } from './TimeNavigator';
import { TimeNavigatorPanel } from './TimeNavigatorPanel';

const hour = 60 * 60 * 1000;

// jsdom has no ResizeObserver, which the navigator measures the plot with
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

vi.mock('@grafana/runtime', () => ({
  config: { theme2: createTheme() },
  getAppEvents: () => undefined,
  getPluginImportUtils: vi.fn(),
}));

// The real module imports uPlot's CSS, which jsdom can't load
vi.mock('@grafana/ui', () => ({
  getPortalContainer: () => document.body,
  Icon: () => null,
  IconButton: ({
    tooltip,
    name,
    ...rest
  }: ButtonHTMLAttributes<HTMLButtonElement> & {
    tooltip?: string;
    name: string;
  }) => (
    <button data-icon={name} {...rest}>
      {tooltip ?? rest['aria-label']}
    </button>
  ),
  PanelChrome: ({
    title,
    actions,
    children,
  }: {
    title?: string;
    actions?: ReactNode;
    children: ReactNode;
  }) => (
    <section aria-label={title}>
      {actions}
      {children}
    </section>
  ),
  PanelContextProvider: ({ children }: { children: ReactNode }) => children,
  SeriesVisibilityChangeMode: {
    ToggleSelection: 'select',
    AppendToSelection: 'append',
    SetExactly: 'setExactly',
  },
  TimePickerTooltip: () => null,
  Tooltip: ({ children }: { children: ReactNode }) => children,
  useStyles2: (getStyles: (theme: GrafanaTheme2) => unknown) =>
    getStyles(createTheme()),
}));

vi.mock('@grafana/ui/unstable', () => ({
  TimeRangeSelector: ({
    onChange,
  }: {
    onChange: (range: TimeRange) => void;
  }) => (
    <button
      onClick={() =>
        onChange(rangeUtil.convertRawToRange({ from: 'now-1h', to: 'now' }))
      }
    >
      Last 1 hour
    </button>
  ),
}));

// jsdom has no layout, so the real hook measures 0x0 and renders no panel
vi.mock('react-use', async (importOriginal) => ({
  ...(await importOriginal<typeof ReactUse>()),
  useMeasure: () => [() => {}, { width: 400, height: 100 }],
}));

const data: PanelData = {
  state: LoadingState.Done,
  series: [],
  timeRange: { from: null!, to: null!, raw: { from: '', to: '' } },
};

vi.mock('../../hooks/useDataQuery', () => ({
  useDataQuery: () => ({ data }),
}));

/** Stands in for the time series panel, which reports drag-selects and pans the same way. */
function FakeTimeSeriesPanel({
  data: panelData,
  timeRange,
  onChangeTimeRange,
}: PanelProps) {
  const from = timeRange.from.valueOf();
  const to = timeRange.to.valueOf();

  return (
    <div>
      <span data-testid="series">
        {panelData.series.map((frame) => frame.name).join(', ')}
      </span>
      <span data-testid="view">{`${timeRange.raw.from} to ${timeRange.raw.to}`}</span>
      <span data-testid="view-from">{from}</span>
      <button
        onClick={() =>
          onChangeTimeRange({ from: from + hour, to: from + 2 * hour })
        }
      >
        Drag-select
      </button>
      <button
        onClick={() => onChangeTimeRange({ from: from - hour, to: to - hour })}
      >
        Pan x axis
      </button>
    </div>
  );
}

function OuterRange() {
  const { from, to } = useTimeRange();
  return <span data-testid="outer">{`${from} to ${to}`}</span>;
}

function renderNavigator() {
  return render(
    <CacheProvider>
      <TimeRangeContextProvider initFrom="now-6h" initTo="now" timeZone="utc">
        <OuterRange />
        <TimeNavigator queries={[]} initFrom="now-24h" initTo="now" />
      </TimeRangeContextProvider>
    </CacheProvider>,
  );
}

const view = () => screen.getByTestId('view').textContent;
const outer = () => screen.getByTestId('outer').textContent;

describe('TimeNavigator', () => {
  beforeEach(() => {
    vi.mocked(getPluginImportUtils).mockReturnValue({
      getPanelPluginFromCache: () => new PanelPlugin(FakeTimeSeriesPanel),
      importPanelPlugin: () => new Promise(() => {}),
    } as unknown as ReturnType<typeof getPluginImportUtils>);
  });

  afterEach(() => {
    cleanup();
  });

  it('shows its own time range, not the one around it', () => {
    renderNavigator();

    expect(view()).toBe('now-24h to now');
    expect(outer()).toBe('now-6h to now');
  });

  it('sets the time range around it from a drag-select', () => {
    renderNavigator();
    const viewFrom = Number(screen.getByTestId('view-from').textContent);

    fireEvent.click(screen.getByText('Drag-select'));

    expect(outer()).toBe(
      `${new Date(viewFrom + hour).toISOString()} to ${new Date(viewFrom + 2 * hour).toISOString()}`,
    );
    expect(view()).toBe('now-24h to now');
  });

  it('moves its own time range when the panel pans', () => {
    renderNavigator();

    fireEvent.click(screen.getByText('Pan x axis'));

    expect(view()).not.toBe('now-24h to now');
    expect(outer()).toBe('now-6h to now');
  });

  it('zooms its own time range and keeps it ending at now', () => {
    renderNavigator();

    fireEvent.click(screen.getByText('Zoom in the navigator'));
    expect(view()).toBe('now-12h to now');

    fireEvent.click(screen.getByText('Zoom out the navigator'));
    fireEvent.click(screen.getByText('Zoom out the navigator'));
    expect(view()).toBe('now-2d to now');
    expect(outer()).toBe('now-6h to now');
  });

  it('moves its own time range by half its span', () => {
    renderNavigator();
    const viewFrom = () => Number(screen.getByTestId('view-from').textContent);
    const start = viewFrom();

    fireEvent.click(screen.getByText('Move the navigator back'));
    expect(viewFrom()).toBe(start - 12 * hour);

    fireEvent.click(screen.getByText('Move the navigator forward'));
    expect(view()).toBe('now-1d to now');
    expect(outer()).toBe('now-6h to now');
  });

  it('sets its own time range from the calendar button', () => {
    renderNavigator();

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Navigator time range: Last 24 hours',
      }),
    );
    fireEvent.click(screen.getByText('Last 1 hour'));

    expect(view()).toBe('now-1h to now');
    expect(outer()).toBe('now-6h to now');
    expect(screen.queryByText('Last 1 hour')).toBeNull();
  });

  it('frames the selection when asked to show it', () => {
    renderNavigator();

    fireEvent.click(screen.getByText('Zoom in and center on selection'));

    // The selection is the last 6 hours, so a view four times as wide stops at now
    expect(view()).toBe('now-1d to now');
  });
});

describe('TimeNavigatorPanel', () => {
  const requests: PanelData = {
    ...data,
    series: [
      toDataFrame({
        name: 'requests',
        fields: [
          { name: 'time', values: [1, 2] },
          { name: 'value', values: [10, 20] },
        ],
      }),
    ],
  };

  beforeEach(() => {
    vi.mocked(getPluginImportUtils).mockReturnValue({
      getPanelPluginFromCache: () => new PanelPlugin(FakeTimeSeriesPanel),
      importPanelPlugin: () => new Promise(() => {}),
    } as unknown as ReturnType<typeof getPluginImportUtils>);
  });

  afterEach(() => {
    cleanup();
  });

  function renderPanel() {
    return render(
      <CacheProvider>
        <TimeRangeContextProvider initFrom="now-6h" initTo="now" timeZone="utc">
          <OuterRange />
          <TimeRangeContextProvider initFrom="now-2d" initTo="now">
            <TimeNavigatorPanel title="Requests" data={requests} />
          </TimeRangeContextProvider>
        </TimeRangeContextProvider>
      </CacheProvider>,
    );
  }

  it('shows the data it is given over the range of its own provider', () => {
    renderPanel();

    expect(screen.getByTestId('series').textContent).toBe('requests');
    expect(view()).toBe('now-2d to now');
    expect(screen.getByRole('region', { name: 'Requests' })).toBeTruthy();
  });

  it('sets the range around its own provider from a drag-select', () => {
    renderPanel();
    const viewFrom = Number(screen.getByTestId('view-from').textContent);

    fireEvent.click(screen.getByText('Drag-select'));

    expect(outer()).toBe(
      `${new Date(viewFrom + hour).toISOString()} to ${new Date(viewFrom + 2 * hour).toISOString()}`,
    );
    expect(view()).toBe('now-2d to now');
  });

  it('asks for a provider of its own when it has none', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() =>
      render(
        <TimeRangeContextProvider>
          <TimeNavigatorPanel data={requests} />
        </TimeRangeContextProvider>,
      ),
    ).toThrow('TimeNavigatorPanel needs a TimeRangeContextProvider of its own');

    vi.mocked(console.error).mockRestore();
  });
});
