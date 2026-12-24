import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentType, ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useDataQuery } from '@grafana/query-ui';
import type * as GrafanaUI from '@grafana/ui';
import {
  Badge,
  Box,
  Button,
  InlineSwitch,
  RadioButtonGroup,
  Stack,
  Text,
} from '@grafana/ui';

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

// Wrap the components whose props the tests check, so a test can read the
// props the host passed.
vi.mock('@grafana/ui', async (importOriginal) => {
  const ui = await importOriginal<typeof GrafanaUI>();
  const spy = <P extends object>(Component: ComponentType<P>) =>
    vi.fn((props: P) => <Component {...props} />);
  return {
    ...ui,
    Badge: spy(ui.Badge),
    Box: spy(ui.Box),
    Button: spy(ui.Button),
    InlineSwitch: spy(ui.InlineSwitch),
    RadioButtonGroup: spy(ui.RadioButtonGroup),
    Stack: spy(ui.Stack),
    Text: spy(ui.Text),
  };
});

function lastProps(component: unknown) {
  return vi.mocked(component as (props: object) => ReactNode).mock
    .lastCall?.[0];
}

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

  describe('@grafana/ui props', () => {
    it('passes Box props under their @grafana/ui names', () => {
      renderNodes([
        el('Box', {
          backgroundColor: 'secondary',
          borderStyle: 'dashed',
          borderColor: 'weak',
          borderRadius: 'default',
        }),
      ]);

      expect(lastProps(Box)).toMatchObject({
        backgroundColor: 'secondary',
        borderStyle: 'dashed',
        borderColor: 'weak',
        borderRadius: 'default',
      });
    });

    it('passes Stack grow as flex-grow', () => {
      renderNodes([el('Stack', { grow: 1, wrap: true })]);

      expect(lastProps(Stack)).toMatchObject({ grow: 1, wrap: true });
      expect(lastProps(Stack)).not.toHaveProperty('flex', 1);
    });

    it('renders Text as a span unless the script sets its element', () => {
      renderNodes([
        el('Text', { variant: 'h3' }, ['Styled only']),
        el('Text', { variant: 'h3', element: 'h3' }, ['Heading']),
      ]);

      expect(screen.queryByRole('heading', { name: 'Styled only' })).toBeNull();
      expect(
        screen.getByRole('heading', { level: 3, name: 'Heading' }),
      ).toBeInTheDocument();
    });

    it('leaves defaults to @grafana/ui', () => {
      renderNodes([
        el('Button', {}, ['Go']),
        el('RadioButtonGroup', { options: [] }),
        el('Badge', { text: 'ok' }),
      ]);

      expect(lastProps(Button)).toMatchObject({
        variant: undefined,
        size: undefined,
      });
      expect(lastProps(RadioButtonGroup)).toMatchObject({ size: undefined });
      expect(lastProps(Badge)).toMatchObject({ color: undefined });
    });

    it.each([
      [
        'Stack',
        Stack,
        {
          direction: 'column-reverse',
          rowGap: 2,
          columnGap: 0.5,
          wrap: 'wrap-reverse',
          justifyContent: 'space-evenly',
        },
      ],
      [
        'Box',
        Box,
        {
          margin: 1,
          paddingX: 2,
          display: 'flex',
          backgroundColor: 'elevated',
          borderColor: 'error',
          boxShadow: 'z2',
        },
      ],
      [
        'Text',
        Text,
        {
          variant: 'code',
          weight: 'light',
          color: 'maxContrast',
          truncate: true,
          textAlignment: 'center',
        },
      ],
      [
        'Button',
        Button,
        {
          variant: 'accent',
          size: 'xs',
          iconPlacement: 'right',
          fullWidth: true,
        },
      ],
      ['Badge', Badge, { color: 'brand' }],
      [
        'RadioButtonGroup',
        RadioButtonGroup,
        { disabled: true, fullWidth: true },
      ],
      ['Switch', InlineSwitch, { disabled: true, invalid: true }],
    ])(
      'passes %s values that @grafana/ui accepts',
      (type, component, props) => {
        renderNodes([el(type, props, type === 'Text' ? ['x'] : [])]);

        expect(lastProps(component)).toMatchObject(props);
      },
    );

    it('passes responsive Stack and Box values', () => {
      renderNodes([
        el('Stack', {
          direction: { xs: 'column', md: 'row' },
          gap: { xs: 1, lg: 3 },
          wrap: { xs: true, md: 'nowrap' },
        }),
        el('Box', {
          padding: { xs: 1, md: 2, xl: 'huge' },
          display: { xs: 'none', md: 'flex' },
        }),
      ]);

      expect(lastProps(Stack)).toMatchObject({
        direction: { xs: 'column', md: 'row' },
        gap: { xs: 1, lg: 3 },
        wrap: { xs: true, md: 'nowrap' },
      });
      expect(lastProps(Box)).toMatchObject({
        padding: { xs: 1, md: 2 },
        display: { xs: 'none', md: 'flex' },
      });
    });

    it.each([
      ['Stack', Stack],
      ['Box', Box],
    ])('passes %s flex and size props', (type, component) => {
      const props = {
        grow: 1,
        shrink: 0,
        basis: '200px',
        flex: '1 1 200px',
        width: { xs: '100%', md: 40 },
        minWidth: 10,
        maxWidth: '80ch',
        height: '50vh',
        minHeight: 0,
        maxHeight: 'none',
      };
      renderNodes([el(type, props)]);

      expect(lastProps(component)).toMatchObject(props);
    });

    it.each([
      ['Stack', Stack],
      ['Box', Box],
    ])('drops unsafe %s flex and size values', (type, component) => {
      renderNodes([
        el(type, {
          width: 'calc(100% + 1px)',
          height: { xs: '10px', md: '1px; position: fixed' },
          basis: 'url(x)',
          flex: '1 1 url(x)',
        }),
      ]);

      expect(lastProps(component)).toMatchObject({
        width: undefined,
        basis: undefined,
        flex: undefined,
      });
      expect(lastProps(component)).toHaveProperty('height', { xs: '10px' });
    });

    it('drops disabled radio options that are not option values', () => {
      renderNodes([
        el('RadioButtonGroup', {
          options: [],
          disabledOptions: ['prod', { evil: true }, 2],
        }),
      ]);

      expect(lastProps(RadioButtonGroup)).toMatchObject({
        disabledOptions: ['prod', 2],
      });
    });
  });
});
