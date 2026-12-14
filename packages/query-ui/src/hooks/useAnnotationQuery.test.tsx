import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { Subject } from 'rxjs';
import {
  type AnnotationQuery,
  type DataQueryRequest,
  type DataSourceApi,
  DataTopic,
  FieldType,
  LoadingState,
  type PanelData,
  toDataFrame,
} from '@grafana/data';
import { getDataSourceInstance } from '@grafana/plugin-compat/datasources';
import { getRunRequest } from '@grafana/runtime';

import { TimeRangeContextProvider } from '../time/TimeRangeContext';
import {
  type AnnotationQueryOptions,
  useAnnotationQuery,
} from './useAnnotationQuery';

vi.mock('@grafana/runtime', async () => {
  const { createTheme } = await import('@grafana/data');
  return {
    config: {
      theme2: createTheme(),
      bootData: { user: { timezone: 'browser' } },
    },
    getRunRequest: vi.fn(),
    getTemplateSrv: () => ({ getVariables: () => [] }),
  };
});

vi.mock('@grafana/plugin-compat/datasources', () => ({
  getDataSourceInstance: vi.fn(),
}));

const query: AnnotationQuery = {
  name: 'Deploys',
  enable: true,
  iconColor: 'red',
  datasource: { uid: 'test-ds' },
  target: { refId: 'A' },
};

/** A data source with standard annotation support. */
const datasource = {
  uid: 'test-ds',
  type: 'test',
  annotations: {},
} as unknown as DataSourceApi;

let requests: Array<Subject<PanelData>> = [];
let requestArgs: DataQueryRequest[] = [];

function respond(index: number, texts: string[]) {
  const frame = toDataFrame({
    fields: [
      {
        name: 'time',
        type: FieldType.time,
        values: texts.map((_, i) => i * 1000),
      },
      { name: 'text', type: FieldType.string, values: texts },
    ],
  });

  requests[index].next({
    state: LoadingState.Done,
    series: [frame],
    timeRange: requestArgs[index].range,
  });
  requests[index].complete();
}

function renderAnnotationQuery(initial: Partial<AnnotationQueryOptions> = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <TimeRangeContextProvider>{children}</TimeRangeContextProvider>
    </QueryClientProvider>
  );

  return renderHook(
    (props: Partial<AnnotationQueryOptions>) =>
      useAnnotationQuery({ query, ...props }),
    { wrapper, initialProps: initial },
  );
}

describe('useAnnotationQuery', () => {
  beforeEach(() => {
    requests = [];
    requestArgs = [];
    vi.mocked(getRunRequest).mockReturnValue((_ds, args) => {
      requestArgs.push(args);
      const request = new Subject<PanelData>();
      requests.push(request);
      return request.asObservable();
    });
    vi.mocked(getDataSourceInstance).mockResolvedValue(datasource);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('returns the events as one frame of the annotations topic', async () => {
    const { result } = renderAnnotationQuery();

    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requestArgs[0].targets).toEqual([{ refId: 'Anno' }]);

    respond(0, ['first', 'second']);

    await waitFor(() => expect(result.current.data).toBeDefined());

    const data = result.current.data!;
    expect(data.series).toEqual([]);
    expect(data.annotations).toHaveLength(1);

    const frame = data.annotations![0];
    expect(frame.meta?.dataTopic).toBe(DataTopic.Annotations);
    expect(frame.fields.find((f) => f.name === 'text')?.values).toEqual([
      'first',
      'second',
    ]);
    expect(frame.fields.find((f) => f.name === 'type')?.values).toEqual([
      'Deploys',
      'Deploys',
    ]);
  });

  it('shares one request between hooks that run the same query', async () => {
    const queryClient = new QueryClient();
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>
        <TimeRangeContextProvider>{children}</TimeRangeContextProvider>
      </QueryClientProvider>
    );

    renderHook(
      () => [useAnnotationQuery({ query }), useAnnotationQuery({ query })],
      { wrapper },
    );

    await waitFor(() => expect(requests).toHaveLength(1));
  });

  it('runs no query and returns no data when disabled', async () => {
    const { result, rerender } = renderAnnotationQuery({ enabled: false });

    // Let the data source lookup and query settle.
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(requests).toHaveLength(0);
    expect(result.current.data).toBeUndefined();

    rerender({ enabled: true });
    await waitFor(() => expect(requests).toHaveLength(1));
    respond(0, ['event']);
    await waitFor(() => expect(result.current.data).toBeDefined());

    rerender({ enabled: false });
    expect(result.current.data).toBeUndefined();
  });

  it('respects query.enable when enabled is not given', async () => {
    const { result } = renderAnnotationQuery({
      query: { ...query, enable: false },
    });

    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(requests).toHaveLength(0);
    expect(result.current.data).toBeUndefined();
  });

  it('returns a query error as panel data in the error state', async () => {
    vi.mocked(getRunRequest).mockReturnValue(() => {
      throw new Error('boom');
    });

    const { result } = renderAnnotationQuery();

    await waitFor(() =>
      expect(result.current.data?.state).toBe(LoadingState.Error),
    );
    expect(result.current.data?.errors).toEqual([{ message: 'boom' }]);
  });

  it('carries errors from an error PanelData into the result', async () => {
    const { result } = renderAnnotationQuery();

    await waitFor(() => expect(requests).toHaveLength(1));
    requests[0].next({
      state: LoadingState.Error,
      series: [],
      errors: [{ message: 'bad query' }],
      timeRange: requestArgs[0].range,
    });
    requests[0].complete();

    await waitFor(() =>
      expect(result.current.data?.state).toBe(LoadingState.Error),
    );
    expect(result.current.data?.errors).toEqual([{ message: 'bad query' }]);
  });

  it('uses the legacy annotationQuery method for data sources without annotation support', async () => {
    const annotationQuery = vi
      .fn()
      .mockResolvedValue([{ time: 1000, text: 'legacy' }]);
    vi.mocked(getDataSourceInstance).mockResolvedValue({
      uid: 'test-ds',
      type: 'prometheus',
      annotationQuery,
    } as unknown as DataSourceApi);

    const { result } = renderAnnotationQuery();

    await waitFor(() => expect(result.current.data).toBeDefined());

    expect(annotationQuery).toHaveBeenCalledWith(
      expect.objectContaining({ annotation: query }),
    );
    expect(requests).toHaveLength(0);
    expect(
      result.current.data!.annotations![0].fields.find((f) => f.name === 'text')
        ?.values,
    ).toEqual(['legacy']);
  });
});
