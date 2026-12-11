import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useDataQuery } from '@grafana/query-ui';

import type { ScriptNode } from '../sandbox/api';
import {
  ScriptNodes,
  type ScriptRuntime,
  ScriptRuntimeContext,
} from './ScriptNodes';

vi.mock('@grafana/query-ui', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  // VizPanel needs a Grafana runtime to load panel plugins; the renderer only
  // has to hand it the right title, config and header actions.
  VizPanel: ({ title, actions }: { title?: string; actions?: ReactNode }) => (
    <section aria-label={title}>{actions}</section>
  ),
  useDataQuery: vi.fn(() => ({ data: undefined })),
}));

function renderNodes(
  nodes: ScriptNode[],
  runtime: Partial<ScriptRuntime> = {},
) {
  const invoke = vi.fn();
  render(
    <ScriptRuntimeContext.Provider value={{ invoke, ...runtime }}>
      <ScriptNodes nodes={nodes} />
    </ScriptRuntimeContext.Provider>,
  );
  return { invoke };
}

const el = (
  type: string,
  props: Record<string, unknown> = {},
  children: ScriptNode[] = [],
): ScriptNode => ({
  type,
  props,
  children,
});

describe('ScriptNodes', () => {
  it('renders script strings as text, never as markup', () => {
    const { container } = render(
      <ScriptNodes
        nodes={[el('Text', {}, ['<img src=x onerror=alert(1)>'])]}
      />,
    );

    expect(
      screen.getByText('<img src=x onerror=alert(1)>'),
    ).toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
  });

  it.each(['div', 'script', 'constructor', '__proto__', 'toString'])(
    'renders an error instead of the unknown element <%s>',
    (type) => {
      const { container } = render(
        <ScriptNodes
          nodes={[
            el(type, {
              dangerouslySetInnerHTML: { __html: '<b id="injected">x</b>' },
            }),
          ]}
        />,
      );

      expect(
        screen.getByText(`Unknown component <${type}>`),
      ).toBeInTheDocument();
      expect(container.querySelector('#injected')).toBeNull();
    },
  );

  it('calls the script handler with no arguments when a button is clicked', async () => {
    const { invoke } = renderNodes([
      el('Button', { onClick: { $fn: '/i0#onClick' } }, ['Drill down']),
    ]);

    await userEvent.click(screen.getByRole('button', { name: 'Drill down' }));

    expect(invoke).toHaveBeenCalledWith('/i0#onClick', []);
  });

  it('names icon-only buttons by their tooltip', () => {
    renderNodes([
      el('Button', {
        icon: 'times',
        tooltip: 'Close drilldown',
        onClick: { $fn: 'x' },
      }),
    ]);

    expect(
      screen.getByRole('button', { name: 'Close drilldown' }),
    ).toBeInTheDocument();
  });

  it('passes the selected option value to a radio group handler', async () => {
    const { invoke } = renderNodes([
      el('RadioButtonGroup', {
        value: 'prod',
        onChange: { $fn: '/i0#onChange' },
        options: [
          { label: 'Production', value: 'prod' },
          { label: 'Staging', value: 'staging' },
          { label: 'Not an option', value: { evil: true } },
        ],
      }),
    ]);

    expect(screen.queryByLabelText('Not an option')).toBeNull();
    await userEvent.click(screen.getByLabelText('Staging'));

    expect(invoke).toHaveBeenCalledWith('/i0#onChange', ['staging']);
  });

  it('passes the checked state to a switch handler', async () => {
    const { invoke } = renderNodes([
      el('Switch', {
        label: 'Only unhealthy',
        value: false,
        onChange: { $fn: 's' },
      }),
    ]);

    await userEvent.click(screen.getByLabelText('Only unhealthy'));

    expect(invoke).toHaveBeenCalledWith('s', [true]);
  });

  it('runs a panel query against the host default data source and renders its header actions', async () => {
    const { invoke } = renderNodes(
      [
        el('Panel', {
          title: 'Error rate',
          viz: 'stat',
          query: { scenarioId: 'random_walk', seriesCount: 1 },
          actions: {
            $nodes: [
              el('Button', {
                tooltip: 'Show details',
                icon: 'search-plus',
                onClick: { $fn: 'd' },
              }),
            ],
          },
        }),
      ],
      { defaultDatasourceUid: 'testdata' },
    );

    expect(vi.mocked(useDataQuery)).toHaveBeenLastCalledWith(
      expect.objectContaining({
        enabled: true,
        queries: [
          {
            refId: 'A',
            datasource: { uid: 'testdata' },
            scenarioId: 'random_walk',
            seriesCount: 1,
          },
        ],
      }),
    );

    const panel = screen.getByRole('region', { name: 'Error rate' });
    await userEvent.click(screen.getByRole('button', { name: 'Show details' }));

    expect(panel).toContainElement(
      screen.getByRole('button', { name: 'Show details' }),
    );
    expect(invoke).toHaveBeenCalledWith('d', []);
  });

  it('does not run a query for a panel without one', () => {
    renderNodes([el('Panel', { title: 'Empty' })]);

    expect(vi.mocked(useDataQuery)).toHaveBeenLastCalledWith(
      expect.objectContaining({ enabled: false, queries: [] }),
    );
  });
});
