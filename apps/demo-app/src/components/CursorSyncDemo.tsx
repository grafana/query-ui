import { CursorSyncProvider, GridPanelLayout, useDataQuery, VizPanel } from '@grafana/query-ui';
import { DashboardCursorSync } from '@grafana/schema';
import { Field, RadioButtonGroup, Stack, Text } from '@grafana/ui';
import { type ReactNode, useState } from 'react';

import { PageWrapper } from './PageWrapper';
import { useTimeSeriesConfig } from './sharedVisualizations';

const syncOptions = [
  { label: 'Off', value: DashboardCursorSync.Off },
  { label: 'Crosshair', value: DashboardCursorSync.Crosshair },
  { label: 'Tooltip', value: DashboardCursorSync.Tooltip },
];

/**
 * Shows how CursorSyncProvider groups panels. Hovering a panel moves the
 * cursor only on the other panels in its group.
 */
export function CursorSyncDemo() {
  const [sync, setSync] = useState(DashboardCursorSync.Tooltip);

  return (
    <PageWrapper title="Cursor sync demo">
      <Stack direction="column" gap={4}>
        <Field label="Sync mode" description="Applies to every provider on this page." noMargin>
          <RadioButtonGroup options={syncOptions} value={sync} onChange={setSync} />
        </Field>

        <DemoSection
          title="One provider"
          description="The three panels sit below one CursorSyncProvider, so they share the cursor with each other only."
        >
          <CursorSyncProvider sync={sync}>
            <GridPanelLayout templateColumns="repeat(3, 1fr)" autoRows="240px">
              <DemoPanel title="Requests" colorIndex={0} />
              <DemoPanel title="Errors" colorIndex={1} />
              <DemoPanel title="Latency" colorIndex={2} />
            </GridPanelLayout>
          </CursorSyncProvider>
        </DemoSection>

        <DemoSection
          title="Named scopes"
          description="Each panel has its own provider. The CPU panels name scope cpu and the memory panels name scope memory, so each pair shares the cursor even though they're interleaved in one grid."
        >
          <GridPanelLayout templateColumns="repeat(2, 1fr)" autoRows="240px">
            <CursorSyncProvider sync={sync} scope="cpu">
              <DemoPanel title="CPU (scope: cpu)" colorIndex={3} />
            </CursorSyncProvider>
            <CursorSyncProvider sync={sync} scope="memory">
              <DemoPanel title="Memory (scope: memory)" colorIndex={4} />
            </CursorSyncProvider>
            <CursorSyncProvider sync={sync} scope="memory">
              <DemoPanel title="Swap (scope: memory)" colorIndex={5} />
            </CursorSyncProvider>
            <CursorSyncProvider sync={sync} scope="cpu">
              <DemoPanel title="Load (scope: cpu)" colorIndex={6} />
            </CursorSyncProvider>
          </GridPanelLayout>
        </DemoSection>

        <DemoSection
          title="No provider"
          description="This panel isn't below any provider, so it never shares the cursor."
        >
          <div style={{ height: 240 }}>
            <DemoPanel title="Unsynced" colorIndex={7} />
          </div>
        </DemoSection>
      </Stack>
    </PageWrapper>
  );
}

function DemoSection({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <Stack direction="column" gap={1}>
      <Text element="h3">{title}</Text>
      <Text color="secondary">{description}</Text>
      {children}
    </Stack>
  );
}

function DemoPanel({ title, colorIndex }: { title: string; colorIndex: number }) {
  const vizConfig = useTimeSeriesConfig(colorIndex);
  const data = useDataQuery({
    queries: [
      {
        refId: 'A',
        datasource: { uid: 'PD8C576611E62080A' },
        scenarioId: 'random_walk',
        alias: title,
        seriesCount: 1,
      },
    ],
    maxDataPoints: 100,
  });

  return <VizPanel title={title} vizConfig={vizConfig} data={data.data} />;
}
