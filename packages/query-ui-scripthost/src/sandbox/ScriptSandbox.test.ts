import { afterEach, describe, expect, it } from 'vitest';

import { findElements, handlerId, textOf } from '../test/helpers';
import { SCRIPT_MODULES, type ScriptQueryResult } from './api';
import {
  DEFAULT_LIMITS,
  MAX_RENDER_PASSES,
  ScriptError,
  type SandboxLimits,
  ScriptSandbox,
} from './ScriptSandbox';

const hostContext = { timeRange: { from: 'now-6h', to: 'now' } };
const created: ScriptSandbox[] = [];

afterEach(() => {
  created.splice(0).forEach((s) => s.dispose());
});

async function load(source: string, limits: SandboxLimits = DEFAULT_LIMITS) {
  const logs: Array<[string, string]> = [];
  const sandbox = await ScriptSandbox.create(
    source,
    (level, message) => logs.push([level, message]),
    limits,
  );
  created.push(sandbox);
  return { sandbox, logs };
}

async function loadError(
  source: string,
  limits?: SandboxLimits,
): Promise<ScriptError> {
  try {
    await load(source, limits);
  } catch (e) {
    if (e instanceof ScriptError) {
      return e;
    }
    throw e;
  }
  throw new Error('Expected the script to fail');
}

function renderError(sandbox: ScriptSandbox): ScriptError {
  try {
    sandbox.render(hostContext);
  } catch (e) {
    if (e instanceof ScriptError) {
      return e;
    }
    throw e;
  }
  throw new Error('Expected the render to fail');
}

describe('ScriptSandbox', () => {
  describe('rendering', () => {
    it('serializes host components, props and text from TSX', async () => {
      const { sandbox } = await load(`
        import { Stack, Text } from '@grafana/ui';
        export default function Dashboard() {
          return (
            <Stack gap={2} direction="column">
              <Text variant="h3">Hello {'world'}</Text>
              {null}{false}{undefined}{42}
            </Stack>
          );
        }
      `);

      const { tree } = sandbox.render(hostContext);

      expect(tree).toHaveLength(1);
      expect(tree[0]).toMatchObject({
        type: 'Stack',
        props: { gap: 2, direction: 'column' },
      });
      expect(findElements(tree, 'Text')[0]?.props).toEqual({ variant: 'h3' });
      expect(textOf(tree)).toBe('Hello world42');
    });

    it('expands function components and fragments, passing children', async () => {
      const { sandbox } = await load(`
        function Section({ title, children }) {
          return <><Text variant="h4">{title}</Text>{children}</>;
        }
        export default function Dashboard() {
          return <Section title="Overview"><Badge text="ok" /></Section>;
        }
      `);

      const { tree } = sandbox.render(hostContext);

      expect(tree.map((n) => (typeof n === 'string' ? n : n.type))).toEqual([
        'Text',
        'Badge',
      ]);
      expect(textOf(tree)).toBe('Overview');
    });

    it('serializes elements passed as props, with working handlers', async () => {
      const { sandbox } = await load(`
        export default function Dashboard() {
          const [open, setOpen] = useState(false);
          return (
            <Panel title={open ? 'open' : 'closed'}
                   actions={<Button icon="search-plus" onClick={() => setOpen(true)} />} />
          );
        }
      `);

      const button = findElements(
        sandbox.render(hostContext).tree,
        'Button',
      )[0];
      expect(button?.props.icon).toBe('search-plus');

      expect(sandbox.invoke(handlerId(button, 'onClick'), [])).toBe(true);
      expect(
        findElements(sandbox.render(hostContext).tree, 'Panel')[0]?.props.title,
      ).toBe('open');
    });

    it('passes the host context to useTimeRange', async () => {
      const { sandbox } = await load(`
        export default function Dashboard() {
          const range = useTimeRange();
          return <Text>{range.from + ' to ' + range.to}</Text>;
        }
      `);

      expect(textOf(sandbox.render(hostContext).tree)).toBe('now-6h to now');
    });
  });

  describe('state and handlers', () => {
    it('runs handlers and reports whether state changed', async () => {
      const { sandbox } = await load(`
        export default function Counter() {
          const [count, setCount] = useState(0);
          return (
            <Stack>
              <Text>{'Count: ' + count}</Text>
              <Button onClick={() => setCount(count + 1)}>Add</Button>
              <Button onClick={() => setCount(count)}>Same</Button>
            </Stack>
          );
        }
      `);

      const [add, same] = findElements(
        sandbox.render(hostContext).tree,
        'Button',
      );

      expect(sandbox.invoke(handlerId(add, 'onClick'), [])).toBe(true);
      expect(textOf(sandbox.render(hostContext).tree)).toContain('Count: 1');
      expect(sandbox.invoke(handlerId(same, 'onClick'), [])).toBe(false);
    });

    it('passes plain-data arguments to handlers', async () => {
      const { sandbox } = await load(`
        export default function Picker() {
          const [env, setEnv] = useState('prod');
          return <RadioButtonGroup value={env} options={[]} onChange={(v) => setEnv(v)} />;
        }
      `);

      const radio = findElements(
        sandbox.render(hostContext).tree,
        'RadioButtonGroup',
      )[0];
      sandbox.invoke(handlerId(radio, 'onChange'), ['staging']);

      expect(
        findElements(sandbox.render(hostContext).tree, 'RadioButtonGroup')[0]
          ?.props.value,
      ).toBe('staging');
    });

    it('keeps handler ids stable across renders', async () => {
      const { sandbox } = await load(`
        export default function D() {
          const [n, setN] = useState(0);
          return <Button onClick={() => setN(n + 1)}>{String(n)}</Button>;
        }
      `);

      const first = handlerId(
        findElements(sandbox.render(hostContext).tree, 'Button')[0],
        'onClick',
      );
      sandbox.invoke(first, []);
      const second = handlerId(
        findElements(sandbox.render(hostContext).tree, 'Button')[0],
        'onClick',
      );

      expect(second).toBe(first);
    });

    it('returns false for an unknown handler id', async () => {
      const { sandbox } = await load(
        `export default function D() { return <Text>x</Text>; }`,
      );
      sandbox.render(hostContext);

      expect(sandbox.invoke('/nope#onClick', [])).toBe(false);
    });

    it('drops component state when the component unmounts', async () => {
      const { sandbox } = await load(`
        function Detail() {
          const [clicks, setClicks] = useState(0);
          return <Button onClick={() => setClicks(clicks + 1)}>{'clicks ' + clicks}</Button>;
        }
        export default function D() {
          const [open, setOpen] = useState(true);
          return (
            <Stack>
              <Switch label="open" value={open} onChange={setOpen} />
              {open && <Detail />}
            </Stack>
          );
        }
      `);
      const toggle = () =>
        handlerId(
          findElements(sandbox.render(hostContext).tree, 'Switch')[0],
          'onChange',
        );
      const click = () =>
        handlerId(
          findElements(sandbox.render(hostContext).tree, 'Button')[0],
          'onClick',
        );

      sandbox.invoke(click(), []);
      expect(textOf(sandbox.render(hostContext).tree)).toBe('clicks 1');

      sandbox.invoke(toggle(), [false]);
      expect(
        findElements(sandbox.render(hostContext).tree, 'Button'),
      ).toHaveLength(0);
      sandbox.invoke(toggle(), [true]);

      expect(textOf(sandbox.render(hostContext).tree)).toBe('clicks 0');
    });

    it('keeps state with the keyed component when siblings are removed', async () => {
      const { sandbox } = await load(`
        function Item({ name }) {
          const [n, setN] = useState(0);
          return <Button onClick={() => setN(n + 1)}>{name + ':' + n}</Button>;
        }
        export default function D() {
          const [items, setItems] = useState(['a', 'b']);
          return (
            <Stack>
              <Switch label="drop a" value={false} onChange={() => setItems(['b'])} />
              {items.map((name) => <Item key={name} name={name} />)}
            </Stack>
          );
        }
      `);
      const buttons = findElements(sandbox.render(hostContext).tree, 'Button');
      sandbox.invoke(handlerId(buttons[1], 'onClick'), []);

      sandbox.render(hostContext);
      sandbox.invoke(
        handlerId(
          findElements(sandbox.render(hostContext).tree, 'Switch')[0],
          'onChange',
        ),
        [true],
      );

      expect(textOf(sandbox.render(hostContext).tree)).toBe('b:1');
    });

    it('rejects hooks called outside a render', async () => {
      const { sandbox } = await load(`
        export default function D() {
          return <Button onClick={() => useState(0)}>x</Button>;
        }
      `);
      const button = findElements(
        sandbox.render(hostContext).tree,
        'Button',
      )[0];

      expect(() => sandbox.invoke(handlerId(button, 'onClick'), [])).toThrow(
        /useState can only be called while a component renders/,
      );
    });
  });

  describe('effects', () => {
    it('renders again until effects stop changing state', async () => {
      const { sandbox } = await load(`
        export default function D() {
          const [n, setN] = useState(0);
          useEffect(() => { if (n < 3) setN(n + 1); });
          return <Text>{'n=' + n}</Text>;
        }
      `);

      expect(textOf(sandbox.render(hostContext).tree)).toBe('n=3');
    });

    it('renders again when state changes while rendering', async () => {
      const { sandbox } = await load(`
        export default function D() {
          const [n, setN] = useState(0);
          if (n < 3) setN(n + 1);
          return <Text>{'n=' + n}</Text>;
        }
      `);

      expect(textOf(sandbox.render(hostContext).tree)).toBe('n=3');
    });

    it('runs cleanups before effects, children before parents, and only when deps change', async () => {
      const { sandbox, logs } = await load(`
        function Child({ n }) {
          useEffect(() => { console.log('child ' + n); return () => console.log('child cleanup ' + n); }, [n]);
          return null;
        }
        export default function D() {
          const [n, setN] = useState(0);
          const [other, setOther] = useState(0);
          useEffect(() => { console.log('parent ' + n); return () => console.log('parent cleanup ' + n); }, [n]);
          return (
            <Stack>
              <Child n={n} />
              <Button onClick={() => setN(n + 1)}>n</Button>
              <Button onClick={() => setOther(other + 1)}>other</Button>
            </Stack>
          );
        }
      `);
      const messages = () => logs.splice(0).map(([, m]) => m);

      const [bumpN, bumpOther] = findElements(
        sandbox.render(hostContext).tree,
        'Button',
      );
      expect(messages()).toEqual(['child 0', 'parent 0']);

      sandbox.invoke(handlerId(bumpOther, 'onClick'), []);
      sandbox.render(hostContext);
      expect(messages()).toEqual([]);

      sandbox.invoke(handlerId(bumpN, 'onClick'), []);
      sandbox.render(hostContext);
      expect(messages()).toEqual([
        'child cleanup 0',
        'parent cleanup 0',
        'child 1',
        'parent 1',
      ]);
    });

    it('runs cleanups when a component unmounts', async () => {
      const { sandbox, logs } = await load(`
        function Child() {
          useEffect(() => () => console.log('unmounted'), []);
          return null;
        }
        export default function D() {
          const [show, setShow] = useState(true);
          return <Stack>{show && <Child />}<Button onClick={() => setShow(false)}>hide</Button></Stack>;
        }
      `);

      const button = findElements(
        sandbox.render(hostContext).tree,
        'Button',
      )[0];
      sandbox.invoke(handlerId(button, 'onClick'), []);
      sandbox.render(hostContext);

      expect(logs).toEqual([['log', 'unmounted']]);
    });

    it('stops a render whose effects never settle', async () => {
      const { sandbox } = await load(`
        export default function D() {
          const [n, setN] = useState(0);
          useEffect(() => setN(n + 1));
          return null;
        }
      `);

      expect(renderError(sandbox).message).toBe(
        `The script changed state on each of ${MAX_RENDER_PASSES} renders in a row. Give useEffect the dependencies it reads, so it runs only when they change.`,
      );
    });

    it('gives all render passes one time budget', async () => {
      // Each pass takes 20ms, so 25 passes would fit 25 budgets of 100ms but not one.
      const { sandbox } = await load(`
        export default function D() {
          const [n, setN] = useState(0);
          useEffect(() => {
            const end = Date.now() + 20;
            while (Date.now() < end) {}
            setN(n + 1);
          });
          return null;
        }
      `);

      expect(renderError(sandbox).message).toBe(
        'Script ran longer than its 100ms budget and was stopped',
      );
    });

    it("returns only the settled render's queries", async () => {
      const { sandbox } = await load(`
        export default function D() {
          const [env, setEnv] = useState('staging');
          useEffect(() => setEnv('prod'), []);
          useQuery({ expr: 'up', env });
          return null;
        }
      `);

      expect(Object.values(sandbox.render(hostContext).queries)).toEqual([
        { expr: 'up', env: 'prod' },
      ]);
    });

    it("keeps the last render's handlers when an effect throws", async () => {
      const { sandbox } = await load(`
        export default function D() {
          const [count, setCount] = useState(0);
          useEffect(() => { if (count === 1) throw new Error('effect failed'); });
          return count === 0 ? <Button onClick={() => setCount((c) => c + 1)}>add</Button> : null;
        }
      `);

      const add = handlerId(
        findElements(sandbox.render(hostContext).tree, 'Button')[0],
        'onClick',
      );
      sandbox.invoke(add, []);

      expect(renderError(sandbox).message).toContain('effect failed');
      expect(sandbox.invoke(add, [])).toBe(true);
    });

    it('rejects a useEffect without a function', async () => {
      const { sandbox } = await load(`
        export default function D() { useEffect(5); return null; }
      `);

      expect(renderError(sandbox).message).toContain(
        'useEffect takes a function',
      );
    });
  });

  describe('memoized values', () => {
    it('recomputes useMemo and useCallback only when deps change', async () => {
      const { sandbox, logs } = await load(`
        export default function D() {
          const [n, setN] = useState(0);
          const [other, setOther] = useState(0);
          const doubled = useMemo(() => { console.log('memo'); return n * 2; }, [n]);
          const onClick = useCallback(() => setN(n + 1), [n]);
          const [first] = useState(() => onClick);
          return (
            <Stack>
              <Text>{doubled + ' ' + (first === onClick)}</Text>
              <Button onClick={onClick}>n</Button>
              <Button onClick={() => setOther(other + 1)}>other</Button>
            </Stack>
          );
        }
      `);
      const label = () =>
        textOf(
          findElements(sandbox.render(hostContext).tree, 'Text')[0]!.children,
        );

      const [bumpN, bumpOther] = findElements(
        sandbox.render(hostContext).tree,
        'Button',
      );
      sandbox.invoke(handlerId(bumpOther, 'onClick'), []);
      const same = label();
      sandbox.invoke(handlerId(bumpN, 'onClick'), []);
      const changed = label();

      expect(same).toBe('0 true');
      expect(changed).toBe('2 false');
      expect(logs.map(([, m]) => m)).toEqual(['memo', 'memo']);
    });

    it('recomputes useMemo on every render without deps', async () => {
      const { sandbox, logs } = await load(`
        export default function D() {
          useMemo(() => console.log('memo'));
          return null;
        }
      `);

      sandbox.render(hostContext);
      sandbox.render(hostContext);

      expect(logs).toHaveLength(2);
    });

    it.each([
      ['useMemo(5)', 'useMemo takes a function'],
      [
        'useCallback(() => 1, 5)',
        'useCallback takes an array of dependencies, or none',
      ],
    ])('rejects %s', async (call, message) => {
      const { sandbox } = await load(`
        export default function D() { ${call}; return null; }
      `);

      expect(renderError(sandbox).message).toContain(message);
    });
  });

  describe('queries', () => {
    it('records queries under an order-independent key and returns host results', async () => {
      const { sandbox } = await load(`
        function A() { const r = useQuery({ scenarioId: 'random_walk', seriesCount: 2 }); return <Text>{r.state}</Text>; }
        function B() {
          const r = useQuery({ seriesCount: 2, scenarioId: 'random_walk' });
          return <Text>{r.series.map((s) => s.name + '=' + s.last).join(',')}</Text>;
        }
        export default function D() { return <Stack><A /><B /></Stack>; }
      `);

      const first = sandbox.render(hostContext);
      const keys = Object.keys(first.queries);
      expect(keys).toHaveLength(1);
      expect(first.queries[keys[0]!]).toEqual({
        scenarioId: 'random_walk',
        seriesCount: 2,
      });
      expect(textOf(first.tree)).toBe('loading');

      const result: ScriptQueryResult = {
        state: 'done',
        series: [
          { name: 'cpu', labels: {}, last: 42, mean: 40, min: 1, max: 99 },
        ],
      };
      sandbox.setQueryResult(keys[0]!, result);

      expect(textOf(sandbox.render(hostContext).tree)).toBe('donecpu=42');
    });

    it('only reports queries made in the latest render', async () => {
      const { sandbox } = await load(`
        export default function D() {
          const [on, setOn] = useState(true);
          if (on) useQuery({ scenarioId: 'a' });
          return <Switch value={on} onChange={setOn} />;
        }
      `);
      const first = sandbox.render(hostContext);
      expect(Object.keys(first.queries)).toHaveLength(1);

      sandbox.invoke(
        handlerId(findElements(first.tree, 'Switch')[0], 'onChange'),
        [false],
      );

      expect(sandbox.render(hostContext).queries).toEqual({});
    });
  });

  describe('modules and errors', () => {
    it('reports syntax errors as compile errors', async () => {
      const error = await loadError(
        `export default function D() { return <Text>; }`,
      );

      expect(error.phase).toBe('compile');
    });

    it.each(Object.entries(SCRIPT_MODULES))(
      'serves %s with exactly its listed exports',
      async (moduleName, names) => {
        const { sandbox } = await load(`
          import * as mod from '${moduleName}';
          export default function D() {
            return Object.keys(mod).filter((k) => k !== 'default').sort().join(',');
          }
        `);

        expect(textOf(sandbox.render(hostContext).tree)).toBe(
          [...names].sort().join(','),
        );
      },
    );

    it('renders components and hooks imported from all three modules', async () => {
      const { sandbox } = await load(`
        import { useState } from '@grafana/react';
        import { Stack, Text } from '@grafana/ui';
        import { Panel, useTimeRange } from '@grafana/query-ui';
        export default function D() {
          const [title] = useState('CPU');
          return <Stack><Text>{useTimeRange().from}</Text><Panel title={title} /></Stack>;
        }
      `);

      const { tree } = sandbox.render(hostContext);
      expect(textOf(tree)).toBe('now-6h');
      expect(findElements(tree, 'Panel')[0]?.props).toEqual({ title: 'CPU' });
    });

    it('names the right module when a script imports from the wrong one', async () => {
      const { sandbox } = await load(`
        import { Stack } from '@grafana/query-ui';
        export default function D() { return <Stack />; }
      `);

      expect(renderError(sandbox).message).toContain(
        '"Stack" is not exported by "@grafana/query-ui". Import it from "@grafana/ui".',
      );
    });

    it('rejects modules other than the script modules', async () => {
      // The import has to be used: sucrase drops unused imports, as TypeScript does.
      const error = await loadError(`
        import { useEffect } from 'react';
        export default function D() { useEffect(() => {}); return null; }
      `);

      expect(error.phase).toBe('load');
      expect(error.message).toContain(
        'Cannot import "react". Scripts can import "@grafana/react", "@grafana/ui", "@grafana/query-ui".',
      );
    });

    it.each(['@grafana/dashboard', 'constructor', '__proto__'])(
      'rejects the module name %s',
      async (moduleName) => {
        const error = await loadError(`
          import { Stack } from '${moduleName}';
          export default function D() { return <Stack />; }
        `);

        expect(error.message).toContain(`Cannot import "${moduleName}"`);
      },
    );

    it('requires a default-exported component', async () => {
      const error = await loadError(`export const value = 1;`);

      expect(error.message).toContain(
        'must export a default function component',
      );
    });

    it('reports errors thrown while rendering', async () => {
      const { sandbox } = await load(
        `export default function D() { throw new Error('boom'); }`,
      );

      const error = renderError(sandbox);
      expect(error.phase).toBe('render');
      expect(error.message).toContain('Error: boom');
    });

    it('rejects plain objects as children', async () => {
      const { sandbox } = await load(
        `export default function D() { return <Stack>{{ a: 1 }}</Stack>; }`,
      );

      expect(renderError(sandbox).message).toContain(
        'Objects are not valid as a child',
      );
    });

    it('forwards console output to the host log', async () => {
      const { sandbox, logs } = await load(`
        export default function D() { console.warn('slow', { ms: 5 }); return null; }
      `);
      sandbox.render(hostContext);

      expect(logs).toEqual([['warn', 'slow {"ms":5}']]);
    });
  });

  describe('isolation and limits', () => {
    it('exposes no browser or host globals', async () => {
      const { sandbox } = await load(`
        const g = globalThis as any;
        const names = ['window', 'document', 'fetch', 'XMLHttpRequest', 'localStorage', 'process', 'setTimeout'];
        export default function D() {
          const viaFunction = new Function('return typeof window')();
          return <Text>{names.map((n) => typeof g[n]).join(',') + '|' + viaFunction}</Text>;
        }
      `);

      expect(textOf(sandbox.render(hostContext).tree)).toBe(
        'undefined,undefined,undefined,undefined,undefined,undefined,undefined|undefined',
      );
    });

    it('stops a render that runs past its time budget', async () => {
      const { sandbox } = await load(
        `export default function D() { while (true) {} }`,
        { ...DEFAULT_LIMITS, renderMs: 20 },
      );
      const start = Date.now();

      const error = renderError(sandbox);

      expect(error.message).toBe(
        'Script ran longer than its 20ms budget and was stopped',
      );
      expect(Date.now() - start).toBeLessThan(1000);
    });

    it('should stop a script that exceeds its memory limit', async () => {
      const memoryBytes = 4 * 1024 * 1024;
      const { sandbox } = await load(
        `export default function D() { new ArrayBuffer(${2 * memoryBytes}); return null; }`,
        { ...DEFAULT_LIMITS, memoryBytes },
      );

      const error = renderError(sandbox);

      expect(error.message).toBe('Script ran out of memory');
    });

    it('caps the number of rendered nodes', async () => {
      // Building 6000 elements can exceed the default time budget on slow CI
      // runners, so give this test a generous one to reach the node cap.
      const { sandbox } = await load(
        `
        export default function D() {
          return <Stack>{Array.from({ length: 6000 }, (_, i) => <Text key={i}>x</Text>)}</Stack>;
        }
      `,
        { ...DEFAULT_LIMITS, renderMs: 5000 },
      );

      expect(renderError(sandbox).message).toContain('more than 5000 nodes');
    });
  });
});
