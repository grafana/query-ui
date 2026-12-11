import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { getFieldDisplayName, FieldType, type PanelData } from '@grafana/data';
import { useDataQuery, useTimeRange } from '@grafana/query-ui';
import { Alert, LoadingPlaceholder } from '@grafana/ui';

import { toDataQuery } from './renderer/props';
import {
  ScriptNodes,
  ScriptRuntimeContext,
  type ScriptRuntime,
} from './renderer/ScriptNodes';
import type {
  ScriptQuery,
  ScriptQueryResult,
  ScriptSeries,
} from './sandbox/api';
import { ScriptHost, type ScriptHostCallbacks } from './ScriptHost';

export interface ScriptedDashboardProps extends ScriptHostCallbacks {
  /** Dashboard script source: TSX that default-exports a component. */
  source: string;
  /** The export that draws the dashboard. Defaults to the script's default export. */
  entry?: string;
  /** Data source for script queries that don't name one. Defaults to Grafana's default data source. */
  defaultDatasourceUid?: string;
}

/**
 * Runs a dashboard script in a QuickJS sandbox and renders its output with
 * host components. Pass stable callbacks: changing them restarts the script.
 */
export function ScriptedDashboard({
  source,
  entry,
  defaultDatasourceUid,
  onLog,
  onStats,
}: ScriptedDashboardProps) {
  const host = useMemo(
    () => new ScriptHost(source, { onLog, onStats }, entry),
    [source, entry, onLog, onStats],
  );

  useEffect(() => {
    host.start();
    return () => host.stop();
  }, [host]);

  const timeRange = useTimeRange().value;
  const from = String(timeRange.raw.from.valueOf());
  const to = String(timeRange.raw.to.valueOf());
  useEffect(
    () => host.setHostContext({ timeRange: { from, to } }),
    [host, from, to],
  );

  const { status, output, error } = useSyncExternalStore(
    host.subscribe,
    host.getSnapshot,
  );

  const runtime = useMemo<ScriptRuntime>(
    () => ({
      invoke: (id, args) => host.invoke(id, args),
      defaultDatasourceUid,
    }),
    [host, defaultDatasourceUid],
  );

  if (status === 'starting') {
    return <LoadingPlaceholder text="Starting sandbox..." />;
  }

  return (
    <ScriptRuntimeContext.Provider value={runtime}>
      {error && (
        <Alert
          severity="error"
          title={`Script error (${error.phase ?? 'host'})`}
        >
          <pre style={{ whiteSpace: 'pre-wrap', margin: 0 }}>
            {error.message}
          </pre>
        </Alert>
      )}
      {output && (
        <>
          {Object.entries(output.queries).map(([key, query]) => (
            <QueryFeeder
              key={key}
              queryKey={key}
              query={query}
              host={host}
              defaultDatasourceUid={defaultDatasourceUid}
            />
          ))}
          <ScriptNodes nodes={output.tree} />
        </>
      )}
    </ScriptRuntimeContext.Provider>
  );
}

interface QueryFeederProps {
  queryKey: string;
  query: ScriptQuery;
  host: ScriptHost;
  defaultDatasourceUid?: string;
}

/**
 * Runs a query the script asked for with `useQuery` and hands it a reduced
 * result. Panels running the same query share the react-query cache entry,
 * so the script and the panel see the same data.
 */
function QueryFeeder({
  queryKey,
  query,
  host,
  defaultDatasourceUid,
}: QueryFeederProps) {
  const dataQuery = toDataQuery(query, defaultDatasourceUid);
  const result = useDataQuery({
    queries: dataQuery ? [dataQuery] : [],
    enabled: Boolean(dataQuery),
    maxDataPoints: 200,
  });
  const lastSent = useRef<string>(undefined);

  useEffect(() => {
    const summary = summarize(result.data, result.error);
    const json = JSON.stringify(summary);
    if (json !== lastSent.current) {
      lastSent.current = json;
      host.setQueryResult(queryKey, summary);
    }
  }, [queryKey, result.data, result.error, host]);

  return null;
}

const MAX_SERIES = 100;

export function summarize(
  data: PanelData | undefined,
  error: Error | null,
): ScriptQueryResult {
  const dataError = data?.errors?.[0];
  if (error || dataError) {
    return {
      state: 'error',
      error: error?.message ?? dataError?.message,
      series: [],
    };
  }
  if (!data || data.series.length === 0) {
    return { state: 'loading', series: [] };
  }

  const series: ScriptSeries[] = [];
  for (const frame of data.series) {
    for (const field of frame.fields) {
      if (field.type !== FieldType.number || series.length >= MAX_SERIES) {
        continue;
      }
      const values = field.values.filter(
        (v): v is number => typeof v === 'number' && Number.isFinite(v),
      );
      series.push({
        name: getFieldDisplayName(field, frame, data.series),
        labels: { ...field.labels },
        last: values.at(-1) ?? null,
        mean: values.length
          ? values.reduce((a, b) => a + b, 0) / values.length
          : null,
        min: values.length ? Math.min(...values) : null,
        max: values.length ? Math.max(...values) : null,
      });
    }
  }
  return { state: 'done', series };
}
