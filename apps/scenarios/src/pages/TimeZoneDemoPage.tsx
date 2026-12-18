import { useState } from 'react';
import {
  dateTime,
  FieldType,
  LoadingState,
  type PanelData,
  toDataFrame,
} from '@grafana/data';
import {
  TimeRangeContextProvider,
  UrlStateProvider,
  VizConfigBuilder,
  VizPanel,
} from '@grafana/query-ui';
import { Checkbox } from '@grafana/ui';

import { ScenarioPage } from '../components/ScenarioPage';
import { FAKE_TIMESERIES_PANEL_ID } from '../grafana/constants';

const vizConfig = new VizConfigBuilder(
  FAKE_TIMESERIES_PANEL_ID,
  '0.0.0',
).build();
const from = '2025-01-15T00:00:00Z';
const to = '2025-01-15T06:00:00Z';
const timeRange = { from: dateTime(from), to: dateTime(to), raw: { from, to } };
const values = [1, 4, 2, 5, 3, 6, 2];
const hourMs = 60 * 60 * 1000;

const data: PanelData = {
  state: LoadingState.Done,
  timeRange,
  request: {
    requestId: 'time-zone-demo',
    app: 'scenarios',
    targets: [],
    scopedVars: {},
    range: timeRange,
    startTime: timeRange.from.valueOf(),
    timezone: 'America/New_York',
    interval: '1h',
    intervalMs: hourMs,
  },
  series: [
    toDataFrame({
      fields: [
        {
          name: 'Time',
          type: FieldType.time,
          values: values.map((_, i) => timeRange.from.valueOf() + i * hourMs),
          config: { unit: 'dateTimeAsIso' },
        },
        { name: 'Value', type: FieldType.number, values },
      ],
    }),
  ],
};

export function TimeZoneDemoPage() {
  const [tokyo, setTokyo] = useState(false);

  return (
    <UrlStateProvider namespace="tz">
      <TimeRangeContextProvider
        cacheKey="panel-time-zone"
        initFrom={from}
        initTo={to}
        timeZone={tokyo ? 'Asia/Tokyo' : 'utc'}
      >
        <ScenarioPage
          title="Panel time zone"
          description="View the same samples in UTC or Tokyo, regardless of the original request’s time zone."
          showTimeControls={false}
        >
          <Checkbox
            label="Show Tokyo time"
            value={tokyo}
            onChange={(event) => setTokyo(event.currentTarget.checked)}
          />
          <div style={{ height: 300 }}>
            <VizPanel title="Fixed samples" vizConfig={vizConfig} data={data} />
          </div>
        </ScenarioPage>
      </TimeRangeContextProvider>
    </UrlStateProvider>
  );
}
