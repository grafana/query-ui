import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  FieldType,
  LoadingState,
  type PanelData,
  toDataFrame,
} from '@grafana/data';
import { useDataQuery } from '@grafana/query-ui';

import { ScriptedDashboard, summarize } from './ScriptedDashboard';

vi.mock('@grafana/query-ui', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useTimeRange: () => ({ value: { raw: { from: 'now-6h', to: 'now' } } }),
  useDataQuery: vi.fn(),
}));

function panelData(
  fields: Array<{ name: string; values: unknown[]; type?: FieldType }>,
): PanelData {
  return {
    state: LoadingState.Done,
    series: [
      toDataFrame({
        fields: [
          { name: 'time', type: FieldType.time, values: [1, 2, 3] },
          ...fields,
        ],
      }),
    ],
    timeRange: {} as PanelData['timeRange'],
  };
}

describe('ScriptedDashboard', () => {
  it('feeds query results to the script and re-renders it on interaction', async () => {
    vi.mocked(useDataQuery).mockReturnValue({
      data: panelData([
        { name: 'cpu', type: FieldType.number, values: [10, 20, 30] },
      ]),
      error: null,
    } as ReturnType<typeof useDataQuery>);

    render(
      <ScriptedDashboard
        defaultDatasourceUid="testdata"
        source={`
          export default function D() {
            const [showMax, setShowMax] = useState(false);
            const result = useQuery({ scenarioId: 'random_walk' });
            const cpu = result.series[0];
            return (
              <Stack>
                <Text>{cpu ? cpu.name + ' last ' + cpu.last : result.state}</Text>
                {showMax && cpu && <Text>{'max ' + cpu.max}</Text>}
                <Button onClick={() => setShowMax(true)}>Show max</Button>
              </Stack>
            );
          }
        `}
      />,
    );

    expect(await screen.findByText('cpu last 30')).toBeInTheDocument();
    expect(vi.mocked(useDataQuery)).toHaveBeenCalledWith(
      expect.objectContaining({
        queries: [
          {
            refId: 'A',
            datasource: { uid: 'testdata' },
            scenarioId: 'random_walk',
          },
        ],
      }),
    );

    await userEvent.click(screen.getByRole('button', { name: 'Show max' }));

    expect(screen.getByText('max 30')).toBeInTheDocument();
  });

  it('shows script errors', async () => {
    vi.mocked(useDataQuery).mockReturnValue({
      data: undefined,
      error: null,
    } as ReturnType<typeof useDataQuery>);

    render(
      <ScriptedDashboard
        source={`export default function D() { throw new Error('bad script'); }`}
      />,
    );

    expect(
      await screen.findByText('Script error (render)'),
    ).toBeInTheDocument();
    expect(screen.getByText(/bad script/)).toBeInTheDocument();
  });
});

describe('summarize', () => {
  it('reports loading until frames arrive', () => {
    expect(summarize(undefined, null)).toEqual({
      state: 'loading',
      series: [],
    });
  });

  it('reports query errors', () => {
    expect(summarize(undefined, new Error('timeout'))).toEqual({
      state: 'error',
      error: 'timeout',
      series: [],
    });
    expect(
      summarize({ ...panelData([]), errors: [{ message: 'bad query' }] }, null),
    ).toMatchObject({
      state: 'error',
      error: 'bad query',
    });
  });

  it('reduces each number field to name, labels and stats, skipping other fields', () => {
    const data = panelData([
      { name: 'cpu', type: FieldType.number, values: [4, null, 2, 6] },
      { name: 'host', type: FieldType.string, values: ['a', 'b', 'c', 'd'] },
    ]);

    expect(summarize(data, null)).toEqual({
      state: 'done',
      series: [{ name: 'cpu', labels: {}, last: 6, mean: 4, min: 2, max: 6 }],
    });
  });
});
