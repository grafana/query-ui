import { useState } from 'react';
import { dateTimeFormat } from '@grafana/data';
import { TimeRangeContextProvider, UrlStateProvider, useDataQuery, useTimeRange, VizPanel } from '@grafana/query-ui';
import { Checkbox } from '@grafana/ui';

import { PageWrapper } from './PageWrapper';
import { plainTimeSeriesGraph } from './sharedVisualizations';

export function TimeZoneDemo() {
  const [tokyo, setTokyo] = useState(false);

  return (
    <UrlStateProvider namespace="tz">
      <TimeRangeContextProvider
        cacheKey="panel-time-zone"
        initFrom="2025-01-15T00:00:00Z"
        initTo="2025-01-15T06:00:00Z"
        timeZone={tokyo ? 'Asia/Tokyo' : 'utc'}
      >
        <PageWrapper title="Panel time zone">
          <Checkbox label="Show Tokyo time" value={tokyo} onChange={(event) => setTokyo(event.currentTarget.checked)} />
          <div style={{ height: 400 }}>
            <TimeZonePanel />
          </div>
        </PageWrapper>
      </TimeRangeContextProvider>
    </UrlStateProvider>
  );
}

function TimeZonePanel() {
  const { value, timeZone } = useTimeRange();
  const { data } = useDataQuery({
    queries: [
      {
        refId: 'A',
        datasource: { uid: 'PD8C576611E62080A' },
        scenarioId: 'csv_metric_values',
        stringInput: '1,4,2,5,3,6,2',
      },
    ],
  });

  const rangeStart = dateTimeFormat(value.from, { timeZone, format: 'HH:mm' });

  return (
    <VizPanel
      title="Fixed samples"
      titleItems={
        <small>
          Range start: {rangeStart} ({timeZone === 'utc' ? 'UTC' : timeZone})
        </small>
      }
      vizConfig={plainTimeSeriesGraph}
      data={data}
    />
  );
}
