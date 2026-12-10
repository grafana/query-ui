import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import type * as ReactUse from 'react-use';
import {
  createTheme,
  type GrafanaTheme2,
  LoadingState,
  type PanelData,
  PanelPlugin,
  type PanelProps,
} from '@grafana/data';
import { getPluginImportUtils } from '@grafana/runtime';

import { CacheProvider } from '../../caching/CacheContext';
import { useTimeRange } from '../../hooks/useTimeRange';
import { TimeRangeContextProvider } from '../../time/TimeRangeContext';
import { TimeNavigator } from './TimeNavigator';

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
  ButtonGroup: ({ children }: { children: ReactNode }) => children,
  DEFAULT_ANNOTATION_COLOR: 'rgba(0, 211, 255, 1)',
  Icon: () => null,
  LoadingBar: () => null,
  PanelContextProvider: ({ children }: { children: ReactNode }) => children,
  SeriesVisibilityChangeMode: {
    ToggleSelection: 'select',
    AppendToSelection: 'append',
    SetExactly: 'setExactly',
  },
  TimeRangePicker: (props: {
    onZoom: () => void;
    onMoveBackward: () => void;
    onMoveForward: () => void;
  }) => (
    <>
      <button onClick={props.onMoveBackward}>Move back</button>
      <button onClick={props.onMoveForward}>Move forward</button>
      <button onClick={props.onZoom}>Zoom out</button>
    </>
  ),
  ToolbarButton: ({
    tooltip,
    onClick,
  }: {
    tooltip: string;
    onClick: () => void;
  }) => <button onClick={onClick}>{tooltip}</button>,
  useStyles2: (getStyles: (theme: GrafanaTheme2) => unknown) =>
    getStyles(createTheme()),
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
function FakeTimeSeriesPanel({ timeRange, onChangeTimeRange }: PanelProps) {
  const from = timeRange.from.valueOf();
  const to = timeRange.to.valueOf();

  return (
    <div>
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

    fireEvent.click(screen.getByText('Zoom out'));
    fireEvent.click(screen.getByText('Zoom out'));
    expect(view()).toBe('now-2d to now');
    expect(outer()).toBe('now-6h to now');
  });

  it('frames the selection when asked to show it', () => {
    renderNavigator();

    fireEvent.click(screen.getByText('Show the selected time range'));

    // The selection is the last 6 hours, so a view four times as wide stops at now
    expect(view()).toBe('now-1d to now');
  });
});
