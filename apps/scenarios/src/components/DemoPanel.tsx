import { useDataQuery, VizConfigBuilder, VizPanel } from '@grafana/query-ui';
import type { ReactElement } from 'react';

import {
  FAKE_RANDOM_WALK_DATASOURCE_UID,
  FAKE_TIMESERIES_PANEL_ID,
} from '../grafana/constants';

const fakeTimeSeriesViz = new VizConfigBuilder(
  FAKE_TIMESERIES_PANEL_ID,
  '0.0.0',
).build();

export interface DemoPanelProps {
  title: string;
  /** Makes the fake data source hold the response back this long, in milliseconds. */
  delayMs?: number;
  /** Panel menu content. The menu button shows all the time. */
  menu?: ReactElement;
}

/** A single panel backed by the fake random-walk data source, shared across demo pages. */
export function DemoPanel({ title, delayMs, menu }: DemoPanelProps) {
  const data = useDataQuery({
    queries: [
      {
        refId: 'A',
        datasource: { uid: FAKE_RANDOM_WALK_DATASOURCE_UID },
        alias: title,
        delayMs,
      },
    ],
    maxDataPoints: 30,
  });

  return (
    <VizPanel
      title={title}
      vizConfig={fakeTimeSeriesViz}
      data={data.data}
      menu={menu}
      showMenuAlways
    />
  );
}
