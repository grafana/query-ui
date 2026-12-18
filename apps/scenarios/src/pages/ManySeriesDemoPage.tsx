import { useState } from 'react';
import { LoadingState } from '@grafana/data';
import { useDataQuery, VizConfigBuilder, VizPanel } from '@grafana/query-ui';
import { InlineSwitch, Stack } from '@grafana/ui';

import { ScenarioPage } from '../components/ScenarioPage';
import {
  FAKE_RANDOM_WALK_DATASOURCE_UID,
  FAKE_TIMESERIES_PANEL_ID,
} from '../grafana/constants';

const fakeTimeSeriesViz = new VizConfigBuilder(
  FAKE_TIMESERIES_PANEL_ID,
  '0.0.0',
).build();

/**
 * One panel with three series and a legend. Clicking a legend item shows only
 * that series; clicking it again shows them all.
 */
export function ManySeriesDemoPage() {
  const [simulateError, setSimulateError] = useState(false);
  const { data } = useDataQuery({
    queries: [
      {
        refId: 'A',
        datasource: { uid: FAKE_RANDOM_WALK_DATASOURCE_UID },
        seriesCount: 3,
      },
    ],
    maxDataPoints: 30,
  });

  const panelData =
    simulateError && data
      ? {
          ...data,
          state: LoadingState.Error,
          errors: [
            ...(data.errors ?? []),
            { message: 'Too many series' },
            { message: 'Query timed out' },
          ],
        }
      : data;

  return (
    <ScenarioPage
      title="Many series demo"
      description="A panel with several series. Click a legend item to toggle series visibility."
    >
      <Stack direction="column" gap={2}>
        <InlineSwitch
          label="Simulate query error"
          showLabel
          value={simulateError}
          onChange={(event) => setSimulateError(event.currentTarget.checked)}
        />
        {/* VizPanel fills its parent, and PluginPage gives it no height */}
        <div style={{ height: 400 }}>
          <VizPanel
            title="Random walk"
            titleItems={
              data && (
                <span>
                  <em>{data.series.length} series returned</em>
                </span>
              )
            }
            vizConfig={fakeTimeSeriesViz}
            data={panelData}
          />
        </div>
      </Stack>
    </ScenarioPage>
  );
}
