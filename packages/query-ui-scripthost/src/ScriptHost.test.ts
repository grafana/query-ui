import { afterEach, describe, expect, it, vi } from 'vitest';

import { ScriptHost } from './ScriptHost';
import { findElements, handlerId, textOf } from './test/helpers';

const hostContext = { timeRange: { from: 'now-1h', to: 'now' } };

const counterScript = `
  export default function Counter() {
    const [count, setCount] = useState(0);
    return (
      <Stack>
        <Text>{'count ' + count}</Text>
        <Button onClick={() => setCount(count + 1)}>add</Button>
        <Button onClick={() => { throw new Error('broken handler'); }}>break</Button>
      </Stack>
    );
  }
`;

const hosts: ScriptHost[] = [];

afterEach(() => {
  hosts.splice(0).forEach((h) => h.stop());
});

async function startHost(source: string, callbacks = {}, entry = '') {
  const host = new ScriptHost(source, callbacks, entry);
  hosts.push(host);
  host.setHostContext(hostContext);
  host.start();
  await vi.waitFor(() =>
    expect(host.getSnapshot().status).not.toBe('starting'),
  );
  return host;
}

const tree = (host: ScriptHost) => host.getSnapshot().output?.tree ?? [];

describe('ScriptHost', () => {
  describe('entry', () => {
    const modules = `
      export function Board() { return <Text>board</Text>; }
      export function History() { return <Text>history</Text>; }
    `;

    it('draws the named export', async () => {
      const host = await startHost(modules, {}, 'History');
      expect(textOf(tree(host))).toBe('history');
    });

    it('fails when the module has no such function export', async () => {
      for (const entry of ['Missing', 'constructor', '__proto__']) {
        const host = await startHost(modules, {}, entry);
        expect(host.getSnapshot().status).toBe('failed');
        expect(host.getSnapshot().error?.message).toContain('named ' + entry);
      }
    });
  });

  it('renders the script once the sandbox starts', async () => {
    const onStats = vi.fn();
    const host = await startHost(counterScript, { onStats });

    expect(host.getSnapshot().status).toBe('ready');
    expect(textOf(tree(host))).toContain('count 0');
    expect(onStats).toHaveBeenCalledWith(
      expect.objectContaining({ renders: 1, queries: 0 }),
    );
  });

  it('renders again and notifies subscribers when a handler changes state', async () => {
    const host = await startHost(counterScript);
    const listener = vi.fn();
    host.subscribe(listener);

    host.invoke(
      handlerId(findElements(tree(host), 'Button')[0], 'onClick'),
      [],
    );

    expect(textOf(tree(host))).toContain('count 1');
    expect(listener).toHaveBeenCalled();
  });

  it('keeps the last output on screen when a handler throws', async () => {
    const host = await startHost(counterScript);

    host.invoke(
      handlerId(findElements(tree(host), 'Button')[1], 'onClick'),
      [],
    );

    const snapshot = host.getSnapshot();
    expect(snapshot.status).toBe('ready');
    expect(snapshot.error?.message).toContain('broken handler');
    expect(textOf(snapshot.output?.tree ?? [])).toContain('count 0');
  });

  it('fails when the script does not compile', async () => {
    const host = await startHost('export default function (');

    expect(host.getSnapshot()).toMatchObject({
      status: 'failed',
      error: { phase: 'compile' },
    });
  });

  it('does not render the host context twice when it has not changed', async () => {
    const onStats = vi.fn();
    const host = await startHost(counterScript, { onStats });

    host.setHostContext({ timeRange: { ...hostContext.timeRange } });
    expect(onStats).toHaveBeenCalledTimes(1);

    host.setHostContext({ timeRange: { from: 'now-6h', to: 'now' } });
    expect(onStats).toHaveBeenCalledTimes(2);
  });

  it('ignores a sandbox that finishes starting after stop', async () => {
    const host = new ScriptHost(counterScript);
    host.setHostContext(hostContext);
    host.start();
    host.stop();

    // Starting again after a stop is what React strict mode does with effects.
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(host.getSnapshot().status).toBe('starting');

    host.start();
    hosts.push(host);
    await vi.waitFor(() => expect(host.getSnapshot().status).toBe('ready'));
  });
});
