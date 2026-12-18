import { type AnnotationQuery, PageLayoutType, store } from '@grafana/data';
import {
  DataSourceVariable,
  GridPanelLayout,
  TimeNavigatorPanel,
  type TimeNavigatorPanelProps,
  TimeNavigatorToggleButton,
  TimeRangeContextPicker,
  TimeRangeContextProvider,
  TimeRangeRefresh,
  UrlStateProvider,
  useAnnotationQuery,
  useApplyAnnotations,
  useDataQuery,
  useInterpolator,
  VariableValueCombobox,
  type VizConfig,
  VizConfigBuilder,
  VizPanel,
} from '@grafana/query-ui';
import { InlineField, RadioButtonGroup, Stack, Text } from '@grafana/ui';
import React, { useMemo, useState } from 'react';

import { PageWrapper } from './PageWrapper';
import { plainTimeSeriesGraph } from './sharedVisualizations';
import { createTimeNavigatorDemoData } from './timeNavigatorDemoData';

/** Remembers in local storage whether the navigator shows. */
const NAVIGATOR_VISIBLE_KEY = 'grafana.query-ui-demo.timeNavigator.visible';

const requestsGraph = VizConfigBuilder.from(plainTimeSeriesGraph).setUnit('reqps').build();
const latencyGraph = VizConfigBuilder.from(plainTimeSeriesGraph).setUnit('ms').build();
const cpuGraph = VizConfigBuilder.from(plainTimeSeriesGraph).setUnit('percent').setMin(0).setMax(100).build();

/**
 * A time navigator above a grid of panels. The navigator shows two days of
 * requests with a few incidents, and the range selected in it is the time range
 * of the panels and of the time picker above it. The Requests panel shows the
 * navigator's data over the selected range, and the other panels show the same
 * incidents in latency, errors and CPU. The button beside the time picker shows
 * or hides the navigator.
 */
export function TimeNavigatorDemo() {
  const [showNavigator, setShowNavigator] = useState(() => store.getBool(NAVIGATOR_VISIBLE_KEY, true));
  // Generated once, so the data ends at the time the demo opened
  const [data] = useState(() => createTimeNavigatorDemoData(Date.now()));

  const onToggleNavigator = (isOpen: boolean) => {
    setShowNavigator(isOpen);
    store.set(NAVIGATOR_VISIBLE_KEY, isOpen);
  };

  return (
    <PageWrapper title="Time navigator demo" layout={PageLayoutType.Canvas}>
      <DataSourceVariable name="ds" pluginId="grafana-testdata-datasource">
        <Stack direction="column" gap={2}>
          <Stack justifyContent="space-between" alignItems="flex-end">
            <VariableValueCombobox name="ds" />
            <Stack>
              <TimeRangeContextPicker />
              <TimeNavigatorToggleButton isOpen={showNavigator} onToggle={onToggleNavigator} />
              <TimeRangeRefresh />
            </Stack>
          </Stack>
          {showNavigator && (
            <>
              <UrlStateProvider namespace="navigator">
                <TimeRangeContextProvider initFrom="now-2d" initTo="now" cacheKey="time-navigator">
                  <RequestsNavigator rawFrameContent={data.requests} incidents={data.incidents} />
                </TimeRangeContextProvider>
              </UrlStateProvider>
              <Text element="p" color="secondary" variant="bodySmall">
                The navigator shows two days of requests, with four incidents marked as annotations: a traffic surge, an
                outage, a slow degradation and a bot scan. Drag across one to see it in the panels below. Drag the
                selection to move it, drag its edges to resize it, or focus an edge and use the arrow keys. Drag the
                navigator&apos;s x axis to pan it, double-click to zoom it out, and use its toolbar to zoom in or set
                its own range.
              </Text>
            </>
          )}
          <GridPanelLayout autoRows="260px">
            <DemoPanel title="Requests" rawFrameContent={data.requests} vizConfig={requestsGraph} />
            <DemoPanel title="Latency by route" rawFrameContent={data.latency} vizConfig={latencyGraph} />
            <DemoPanel title="Errors" rawFrameContent={data.errors} vizConfig={requestsGraph} />
            <DemoPanel title="CPU usage" rawFrameContent={data.cpu} vizConfig={cpuGraph} />
          </GridPanelLayout>
        </Stack>
      </DataSourceVariable>
    </PageWrapper>
  );
}

type SelectionColor = NonNullable<TimeNavigatorPanelProps['selectionColor']>;

interface RequestsNavigatorProps {
  /** The testdata `raw_frame` content of the requests graph. */
  rawFrameContent: string;
  /** The testdata `raw_frame` content of the incident annotations. */
  incidents: string;
}

/**
 * The navigator's graph and its annotations. It renders inside the navigator's
 * own time range provider, so its queries cover the navigator's two days, not
 * the range selected in it.
 */
function RequestsNavigator({ rawFrameContent, incidents }: RequestsNavigatorProps) {
  const [selectionColor, setSelectionColor] = useState<SelectionColor>('light-blue');
  const [ds, loading] = useInterpolator('${ds}');
  const { data } = useDataQuery({
    enabled: !loading,
    queries: [{ refId: 'A', datasource: { uid: ds }, scenarioId: 'raw_frame', rawFrameContent }],
  });

  const query = useMemo<AnnotationQuery>(
    () => ({
      name: 'Incidents',
      iconColor: 'red',
      enable: true,
      datasource: { uid: ds },
      target: { refId: 'Anno', scenarioId: 'raw_frame', rawFrameContent: incidents } as AnnotationQuery['target'],
    }),
    [ds, incidents]
  );
  const annotations = useAnnotationQuery({ query, enabled: !loading });
  const panelData = useApplyAnnotations(data, annotations.data);

  return (
    <>
      <InlineField label="Selection color">
        <RadioButtonGroup<SelectionColor>
          options={[
            { label: 'Light blue', value: 'light-blue' },
            { label: 'Text', value: 'text' },
          ]}
          value={selectionColor}
          onChange={setSelectionColor}
        />
      </InlineField>
      <TimeNavigatorPanel title="Requests" data={panelData} selectionColor={selectionColor} />
    </>
  );
}

interface DemoPanelProps {
  title: string;
  /** The testdata `raw_frame` content the panel shows. */
  rawFrameContent: string;
  vizConfig: VizConfig;
}

const DemoPanel = React.memo(function DemoPanel({ title, rawFrameContent, vizConfig }: DemoPanelProps) {
  const [ds, loading] = useInterpolator('${ds}');
  const { data } = useDataQuery({
    enabled: !loading,
    queries: [{ refId: 'A', datasource: { uid: ds }, scenarioId: 'raw_frame', rawFrameContent }],
  });

  return <VizPanel title={title} vizConfig={vizConfig} data={data} />;
});
