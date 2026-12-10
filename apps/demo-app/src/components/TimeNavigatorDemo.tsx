import {
  DataSourceVariable,
  GridPanelLayout,
  TimeNavigator,
  useDataQuery,
  useInterpolator,
  VariableValueCombobox,
  VizPanel,
} from '@grafana/query-ui';
import { Stack, Text } from '@grafana/ui';
import React from 'react';

import { PageWrapper } from './PageWrapper';
import { plainTimeSeriesGraph } from './sharedVisualizations';

/**
 * A time navigator above a grid of panels. The navigator shows the last two
 * days by default, and the range selected in it is the time range of the
 * panels and of the time picker in the page toolbar.
 */
export function TimeNavigatorDemo() {
  return (
    <PageWrapper title="Time navigator demo">
      <DataSourceVariable name="ds" pluginId="grafana-testdata-datasource">
        <Stack direction="column" gap={2}>
          <Stack>
            <VariableValueCombobox name="ds" />
          </Stack>
          <Navigator />
          <Text element="p" color="secondary" variant="bodySmall">
            Drag across the navigator to select a time range for the panels below. Drag the selection to move it, drag
            its edges to resize it, or focus an edge and use the arrow keys. Drag the navigator&apos;s x axis to pan it,
            double-click to zoom it out, and use its toolbar to zoom in or set its own range.
          </Text>
          <GridPanelLayout autoRows="260px">
            <DemoPanel title="Requests" seriesCount={1} />
            <DemoPanel title="Latency by route" seriesCount={3} />
            <DemoPanel title="Errors" seriesCount={2} />
            <DemoPanel title="Saturation" seriesCount={1} />
          </GridPanelLayout>
        </Stack>
      </DataSourceVariable>
    </PageWrapper>
  );
}

function Navigator() {
  const [ds, loading] = useInterpolator('${ds}');

  // The navigator queries as soon as it mounts, so wait for the data source
  if (loading) {
    return null;
  }

  return (
    <TimeNavigator
      title="Time navigator"
      initFrom="now-2d"
      initTo="now"
      queries={[{ refId: 'A', datasource: { uid: ds }, scenarioId: 'random_walk', seriesCount: 1, alias: 'Requests' }]}
    />
  );
}

const DemoPanel = React.memo(function DemoPanel(props: { title: string; seriesCount: number }) {
  const [ds, loading] = useInterpolator('${ds}');
  const { data } = useDataQuery({
    enabled: !loading,
    queries: [{ refId: 'A', datasource: { uid: ds }, scenarioId: 'random_walk', seriesCount: props.seriesCount }],
  });

  return <VizPanel title={props.title} vizConfig={plainTimeSeriesGraph} data={data} />;
});
