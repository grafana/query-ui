import { ThresholdsMode } from '@grafana/data';
import {
  GridPanelLayout,
  vizConfigPresets,
  useDataQuery,
  type VizConfig,
  VizConfigBuilder,
  VizPanel,
} from '@grafana/query-ui';
import { Stack, Text } from '@grafana/ui';

import { PageWrapper } from './PageWrapper';

interface DataShape {
  seriesCount: number;
  maxDataPoints: number;
}

const single: DataShape = { seriesCount: 1, maxDataPoints: 100 };
const singleFewPoints: DataShape = { seriesCount: 1, maxDataPoints: 30 };
const multi: DataShape = { seriesCount: 4, maxDataPoints: 100 };
const multiFewPoints: DataShape = { seriesCount: 4, maxDataPoints: 30 };
const fewSeries: DataShape = { seriesCount: 3, maxDataPoints: 50 };
const barchartData: DataShape = { seriesCount: 3, maxDataPoints: 12 };

interface PresetGroup {
  key: keyof typeof vizConfigPresets;
  title: string;
  /** Minimum panel width in pixels. */
  minWidth: number;
  /** The data each preset is shown with. Grafana offers some presets only for certain data shapes. */
  dataFor: (key: string) => DataShape;
}

const groups: PresetGroup[] = [
  {
    key: 'timeseries',
    title: 'Time series',
    minWidth: 480,
    dataFor: (key) => {
      switch (key) {
        case 'bars':
        case 'barsScheme':
          return singleFewPoints;
        case 'linesWithPoints':
        case 'stackedLines':
        case 'stackedPercent':
          return multi;
        case 'stackedBars':
          return multiFewPoints;
        default:
          return single;
      }
    },
  },
  { key: 'barchart', title: 'Bar chart', minWidth: 480, dataFor: () => barchartData },
  { key: 'bargauge', title: 'Bar gauge', minWidth: 384, dataFor: () => multi },
  { key: 'gauge', title: 'Gauge', minWidth: 320, dataFor: () => single },
  {
    key: 'stat',
    title: 'Stat',
    minWidth: 320,
    dataFor: (key) => (key.startsWith('horizontal') ? fewSeries : single),
  },
];

interface ExtendedPreset {
  title: string;
  /** The code that builds `vizConfig`, shown in the panel's info tooltip. */
  code: string;
  vizConfig: VizConfig;
  data: DataShape;
}

/** Presets changed with `VizConfigBuilder.from`, the way a library consumer would adapt one to their data. */
const extendedPresets: ExtendedPreset[] = [
  {
    title: 'vizConfigPresets.gauge.neon as a 0 to 100 percent gauge',
    code: "VizConfigBuilder.from(vizConfigPresets.gauge.neon).setUnit('percent').setMin(0).setMax(100)",
    vizConfig: VizConfigBuilder.from(vizConfigPresets.gauge.neon).setUnit('percent').setMin(0).setMax(100).build(),
    data: single,
  },
  {
    title: 'vizConfigPresets.bargauge.gradient as a 0 to 100 percent bar gauge',
    code: "VizConfigBuilder.from(vizConfigPresets.bargauge.gradient).setUnit('percent').setMin(0).setMax(100)",
    vizConfig: VizConfigBuilder.from(vizConfigPresets.bargauge.gradient)
      .setUnit('percent')
      .setMin(0)
      .setMax(100)
      .build(),
    data: fewSeries,
  },
  {
    title: 'vizConfigPresets.timeseries.lineFill in milliseconds',
    code: "VizConfigBuilder.from(vizConfigPresets.timeseries.lineFill).setUnit('ms').setDecimals(0)",
    vizConfig: VizConfigBuilder.from(vizConfigPresets.timeseries.lineFill).setUnit('ms').setDecimals(0).build(),
    data: single,
  },
  {
    title: 'vizConfigPresets.stat.thresholdBackgroundSparkline with custom thresholds',
    code: "VizConfigBuilder.from(vizConfigPresets.stat.thresholdBackgroundSparkline).setUnit('reqps').setThresholds({ ... })",
    vizConfig: VizConfigBuilder.from(vizConfigPresets.stat.thresholdBackgroundSparkline)
      .setUnit('reqps')
      .setThresholds({
        mode: ThresholdsMode.Absolute,
        steps: [
          { value: -Infinity, color: 'blue' },
          { value: 20, color: 'purple' },
        ],
      })
      .build(),
    data: single,
  },
];

/** Every preset exported from `vizConfigPresets`, grouped by visualization. */
export function PresetsDemo() {
  return (
    <PageWrapper title="Visualization presets demo">
      <Stack direction="column" gap={4}>
        {groups.map((group) => (
          <Stack key={group.key} direction="column" gap={2}>
            <Text element="h2" variant="h3">
              {group.title}
            </Text>
            <GridPanelLayout
              templateColumns={`repeat(auto-fill, minmax(${group.minWidth}px, 1fr))`}
              autoRows="260px"
              isLazy
            >
              {Object.entries<VizConfig>(vizConfigPresets[group.key]).map(([key, vizConfig]) => (
                <PresetPanel
                  key={key}
                  title={`vizConfigPresets.${group.key}.${key}`}
                  vizConfig={vizConfig}
                  data={group.dataFor(key)}
                />
              ))}
            </GridPanelLayout>
          </Stack>
        ))}
        <Stack direction="column" gap={2}>
          <Text element="h2" variant="h3">
            Extending presets
          </Text>
          <GridPanelLayout templateColumns="repeat(auto-fill, minmax(480px, 1fr))" autoRows="260px" isLazy>
            {extendedPresets.map(({ title, code, vizConfig, data }) => (
              <PresetPanel key={title} title={title} description={`\`${code}\``} vizConfig={vizConfig} data={data} />
            ))}
          </GridPanelLayout>
        </Stack>
      </Stack>
    </PageWrapper>
  );
}

interface PresetPanelProps {
  title: string;
  description?: string;
  vizConfig: VizConfig;
  data: DataShape;
}

function PresetPanel({ title, description, vizConfig, data }: PresetPanelProps) {
  const result = useDataQuery({
    queries: [
      {
        refId: 'A',
        datasource: { uid: 'PD8C576611E62080A' },
        scenarioId: 'random_walk',
        seriesCount: data.seriesCount,
      },
    ],
    maxDataPoints: data.maxDataPoints,
  });

  return <VizPanel title={title} description={description} vizConfig={vizConfig} data={result.data} />;
}
