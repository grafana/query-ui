import type { AnnotationQuery, DataTransformerConfig } from '@grafana/data';
import {
  applyAnnotations,
  DataSourceVariable,
  GridPanelLayout,
  useAnnotationQuery,
  useDataQuery,
  useDataTransformer,
  useInterpolator,
  VariableValueCombobox,
  VizPanel,
} from '@grafana/query-ui';
import { InlineSwitch, Stack } from '@grafana/ui';
import { useMemo, useState } from 'react';

import { PageWrapper } from './PageWrapper';
import { plainTimeSeriesGraph } from './sharedVisualizations';

/**
 * Mirrors the annotations demo of the grafana/scenes demo app. Scenes attaches
 * annotation layers to a scene, a panel, or a query runner. Here each panel
 * calls `useAnnotationQuery` for the annotations it shows and merges them into
 * its data with `applyAnnotations`. Panels that run the same annotation query
 * share one request, so the global annotations run once for the whole page.
 */
export function AnnotationsDemo() {
  const [globalEnabled, setGlobalEnabled] = useState(true);

  return (
    <PageWrapper title="Annotations demo">
      <DataSourceVariable name="ds" pluginId="grafana-testdata-datasource">
        <Stack direction="column" gap={3}>
          <Stack alignItems="center" gap={2}>
            <VariableValueCombobox name="ds" />
            <AnnotationToggle label="Global annotations" value={globalEnabled} onChange={setGlobalEnabled} />
          </Stack>
          <GridPanelLayout>
            <GlobalAnnotationsPanel globalEnabled={globalEnabled} />
            <LocalAnnotationsPanel />
            <CombinedAnnotationsPanel globalEnabled={globalEnabled} />
            <TransformedGlobalAnnotationsPanel globalEnabled={globalEnabled} />
            <TransformedLocalAnnotationsPanel globalEnabled={globalEnabled} />
          </GridPanelLayout>
        </Stack>
      </DataSourceVariable>
    </PageWrapper>
  );
}

interface GlobalAnnotationsProps {
  globalEnabled: boolean;
}

function GlobalAnnotationsPanel({ globalEnabled }: GlobalAnnotationsProps) {
  const data = useTestDataQuery({ scenarioId: 'slow_query', stringInput: '5s' });
  const global = useTestAnnotations(globalAnnotation, globalEnabled);
  const panelData = useMemo(() => applyAnnotations(data, global), [data, global]);

  return (
    <VizPanel
      title="Global annotations only"
      description="Runs a 5 second slow query. The annotations show once the query is done, since they attach to its data."
      vizConfig={plainTimeSeriesGraph}
      data={panelData}
    />
  );
}

function LocalAnnotationsPanel() {
  const [enabled, setEnabled] = useState(true);
  const data = useTestDataQuery({ scenarioId: 'random_walk' });
  const local = useTestAnnotations(localAnnotation, enabled);
  const panelData = useMemo(() => applyAnnotations(data, local), [data, local]);

  return (
    <VizPanel
      title="Local annotations"
      description="Shows only the annotations of its own query, toggled from the panel header."
      vizConfig={plainTimeSeriesGraph}
      data={panelData}
      actions={<AnnotationToggle label="Local" value={enabled} onChange={setEnabled} />}
    />
  );
}

function CombinedAnnotationsPanel({ globalEnabled }: GlobalAnnotationsProps) {
  const [enabled, setEnabled] = useState(true);
  const data = useTestDataQuery({ scenarioId: 'random_walk' });
  const global = useTestAnnotations(globalAnnotation, globalEnabled);
  const independent = useTestAnnotations(independentAnnotation, enabled);
  const panelData = useMemo(() => applyAnnotations(data, global, independent), [data, global, independent]);

  return (
    <VizPanel
      title="Combined global and local annotations"
      vizConfig={plainTimeSeriesGraph}
      data={panelData}
      actions={<AnnotationToggle label="Local" value={enabled} onChange={setEnabled} />}
    />
  );
}

function TransformedGlobalAnnotationsPanel({ globalEnabled }: GlobalAnnotationsProps) {
  const data = useTestDataQuery(csvQuery);
  const transformed = useDataTransformer(multiplyBy2, data);
  const global = useTestAnnotations(globalAnnotation, globalEnabled);
  // Annotations go in after the transformation, so a new set of them doesn't run it again.
  const panelData = useMemo(() => applyAnnotations(transformed, global), [transformed, global]);

  return <VizPanel title="Transformed data and global annotations" vizConfig={plainTimeSeriesGraph} data={panelData} />;
}

function TransformedLocalAnnotationsPanel({ globalEnabled }: GlobalAnnotationsProps) {
  const [enabled, setEnabled] = useState(true);
  const data = useTestDataQuery(csvQuery);
  const transformed = useDataTransformer(multiplyBy5, data);
  const global = useTestAnnotations(globalAnnotation, globalEnabled);
  const local = useTestAnnotations(transformedLocalAnnotation, enabled);
  const panelData = useMemo(() => applyAnnotations(transformed, global, local), [transformed, global, local]);

  return (
    <VizPanel
      title="Transformed data, global and local annotations"
      vizConfig={plainTimeSeriesGraph}
      data={panelData}
      actions={<AnnotationToggle label="Local" value={enabled} onChange={setEnabled} />}
    />
  );
}

interface AnnotationToggleProps {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}

function AnnotationToggle({ label, value, onChange }: AnnotationToggleProps) {
  return (
    <InlineSwitch
      label={label}
      showLabel
      transparent
      value={value}
      onChange={(event) => onChange(event.currentTarget.checked)}
    />
  );
}

interface TestDataQuery {
  scenarioId: string;
  stringInput?: string;
}

/** Runs a testdata query against the data source in `ds`, once it has loaded. */
function useTestDataQuery(target: TestDataQuery) {
  const [ds, loading] = useInterpolator('${ds}');
  const { data } = useDataQuery({
    enabled: !loading,
    queries: [{ refId: 'A', datasource: { uid: ds }, ...target }],
  });

  return data;
}

/** Runs a testdata annotation query against the data source in `ds`, once it has loaded. */
function useTestAnnotations(annotation: TestAnnotation, enabled: boolean) {
  const [ds, loading] = useInterpolator('${ds}');
  const query = useMemo(() => toAnnotationQuery(annotation, ds), [annotation, ds]);
  const { data } = useAnnotationQuery({ query, enabled: enabled && !loading });

  return data;
}

interface TestAnnotation {
  name: string;
  iconColor: string;
  /** How many annotations the testdata scenario returns. */
  lines: number;
}

const globalAnnotation: TestAnnotation = { name: 'Global annotations', iconColor: 'yellow', lines: 10 };
const localAnnotation: TestAnnotation = { name: 'Local annotations', iconColor: 'red', lines: 5 };
const independentAnnotation: TestAnnotation = { name: 'Independent annotations', iconColor: 'purple', lines: 3 };
const transformedLocalAnnotation: TestAnnotation = {
  name: 'Transformed local annotations',
  iconColor: 'green',
  lines: 4,
};

function toAnnotationQuery({ name, iconColor, lines }: TestAnnotation, ds: string): AnnotationQuery {
  return {
    name,
    iconColor,
    enable: true,
    datasource: { uid: ds },
    target: { refId: 'Anno', scenarioId: 'annotations', lines } as AnnotationQuery['target'],
  };
}

const csvQuery: TestDataQuery = { scenarioId: 'csv_metric_values', stringInput: '1,20,90,30,5,0' };

function multiplyBy(factor: number): DataTransformerConfig[] {
  return [
    {
      id: 'calculateField',
      options: {
        mode: 'binary',
        reduce: { reducer: 'sum' },
        binary: {
          left: { matcher: { id: 'byType', options: 'number' } },
          operator: '*',
          right: { fixed: `${factor}` },
        },
      },
    },
  ];
}

const multiplyBy2 = multiplyBy(2);
const multiplyBy5 = multiplyBy(5);
