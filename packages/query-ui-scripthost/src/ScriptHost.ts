import type { HandlerArg } from './renderer/ScriptNodes';
import type {
  ScriptHostContext,
  ScriptQueryResult,
  ScriptRenderOutput,
} from './sandbox/api';
import { ScriptSandbox, type SandboxLog } from './sandbox/ScriptSandbox';

export interface RenderStats {
  renderMs: number;
  renders: number;
  queries: number;
}

export interface ScriptHostSnapshot {
  status: 'starting' | 'ready' | 'failed';
  output?: ScriptRenderOutput;
  error?: Error & { phase?: string };
}

export interface ScriptHostCallbacks {
  onLog?: SandboxLog;
  onStats?: (stats: RenderStats) => void;
}

/**
 * Owns one sandbox and its latest render, as an external store for
 * `useSyncExternalStore`. The script renders again after it changes state,
 * when a query result arrives, and when the host context changes.
 */
export class ScriptHost {
  private sandbox?: ScriptSandbox;
  private generation = 0;
  private renders = 0;
  private listeners = new Set<() => void>();
  private snapshot: ScriptHostSnapshot = { status: 'starting' };
  private hostContext?: ScriptHostContext;
  private hostContextJson = '';

  constructor(
    private source: string,
    private callbacks: ScriptHostCallbacks = {},
    /** The export that draws the dashboard. Without it, the default export does. */
    private entry = '',
  ) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = () => this.snapshot;

  start() {
    const generation = ++this.generation;
    this.renders = 0;
    this.update({ status: 'starting' });

    ScriptSandbox.create(
      this.source,
      (level, message) => this.callbacks.onLog?.(level, message),
      undefined,
      this.entry,
    )
      .then((sandbox) => {
        if (generation !== this.generation) {
          sandbox.dispose();
          return;
        }
        this.sandbox = sandbox;
        this.render();
      })
      .catch(
        (e) =>
          generation === this.generation &&
          this.update({ status: 'failed', error: toError(e) }),
      );
  }

  stop() {
    this.generation++;
    this.sandbox?.dispose();
    this.sandbox = undefined;
  }

  setHostContext(context: ScriptHostContext) {
    const json = JSON.stringify(context);
    if (json === this.hostContextJson) {
      return;
    }
    this.hostContextJson = json;
    this.hostContext = context;
    this.render();
  }

  invoke(handlerId: string, args: HandlerArg[]) {
    this.guard(() => {
      if (this.sandbox?.invoke(handlerId, args)) {
        this.render();
      }
    });
  }

  setQueryResult(key: string, result: ScriptQueryResult) {
    this.guard(() => {
      if (this.sandbox) {
        this.sandbox.setQueryResult(key, result);
        this.render();
      }
    });
  }

  private render() {
    const sandbox = this.sandbox;
    if (!sandbox || !this.hostContext) {
      return;
    }
    this.guard(() => {
      const start = performance.now();
      const output = sandbox.render(this.hostContext!);
      this.renders++;
      this.callbacks.onStats?.({
        renderMs: performance.now() - start,
        renders: this.renders,
        queries: Object.keys(output.queries).length,
      });
      this.update({ status: 'ready', output });
    });
  }

  /** Keeps the last good output on screen and shows the error above it. */
  private guard(fn: () => void) {
    try {
      fn();
    } catch (e) {
      this.update({
        ...this.snapshot,
        status: this.snapshot.output ? 'ready' : 'failed',
        error: toError(e),
      });
    }
  }

  private update(snapshot: ScriptHostSnapshot) {
    this.snapshot = snapshot;
    this.listeners.forEach((l) => l());
  }
}

function toError(e: unknown): Error {
  return e instanceof Error ? e : new Error(String(e));
}
