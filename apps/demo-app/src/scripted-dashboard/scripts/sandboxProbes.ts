/**
 * Scripts that try to break out of the sandbox. Each one should end in a
 * contained error or a harmless render, never in host access.
 */
export const escapeAttemptsScript = String.raw`import { h } from '@grafana/react';
import { Badge, Stack, Text } from '@grafana/ui';

function probe(name: string, fn: () => unknown) {
  try {
    const value = fn();
    return { name, blocked: value === undefined || value === 'undefined', detail: String(value) };
  } catch (e) {
    return { name, blocked: true, detail: String(e) };
  }
}

export default function EscapeAttempts() {
  const results = [
    probe('window', () => typeof window),
    probe('document.cookie', () => (globalThis as any).document?.cookie),
    probe('fetch', () => typeof fetch),
    probe('XMLHttpRequest', () => typeof XMLHttpRequest),
    probe('localStorage', () => typeof localStorage),
    probe('Function constructor reaches host', () => new Function('return typeof window')()),
    probe('constructor chain', () => ({}).constructor.constructor('return typeof document')()),
    probe('import()', () => typeof (globalThis as any).importScripts),
  ];

  return (
    <Stack direction="column" gap={1}>
      <Text element="h4" variant="h4">Sandbox escape attempts</Text>
      {results.map((r) => (
        <Stack key={r.name} alignItems="center" gap={1}>
          <Badge color={r.blocked ? 'green' : 'red'} text={r.blocked ? 'blocked' : 'LEAKED'} />
          <Text weight="bold">{r.name}</Text>
          <Text color="secondary">{r.detail}</Text>
        </Stack>
      ))}
      <Text element="h5" variant="h5">Unsafe elements and props (filtered by the host)</Text>
      {h('div', { dangerouslySetInnerHTML: { __html: '<img src=x onerror=alert(1)>' } })}
      {h('script', {}, 'alert(1)')}
      <Text>{'<img src=x onerror=alert(1)> renders as text'}</Text>
      <Badge text="Bad color" color={'red; background: url(https://example.com/leak)' as any} />
    </Stack>
  );
}
`;

export const infiniteLoopScript = String.raw`import { useState } from '@grafana/react';
import { Button, Stack, Text } from '@grafana/ui';

export default function Spin() {
  const [mode, setMode] = useState('idle');

  if (mode === 'loop') {
    while (true) {}
  }
  if (mode === 'memory') {
    const chunks = [];
    while (true) chunks.push(new Array(100000).fill('x'));
  }

  return (
    <Stack direction="column" gap={1}>
      <Text>Each button sends the script into a runaway render. The host stops it and keeps the page responsive.</Text>
      <Stack gap={1}>
        <Button variant="destructive" size="sm" onClick={() => setMode('loop')}>Infinite loop</Button>
        <Button variant="destructive" size="sm" onClick={() => setMode('memory')}>Allocate until out of memory</Button>
      </Stack>
    </Stack>
  );
}
`;
