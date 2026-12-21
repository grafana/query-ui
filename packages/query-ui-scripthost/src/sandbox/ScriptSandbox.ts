import type {
  QuickJSContext,
  QuickJSRuntime,
  QuickJSWASMModule,
} from 'quickjs-emscripten-core';

import type {
  ScriptHostContext,
  ScriptQueryResult,
  ScriptRenderOutput,
} from './api';
import { PRELUDE } from './prelude';

/** Limits for one sandbox. Each call into the VM gets its own time budget. */
export interface SandboxLimits {
  memoryBytes: number;
  stackBytes: number;
  loadMs: number;
  renderMs: number;
  invokeMs: number;
}

export const DEFAULT_LIMITS: SandboxLimits = {
  memoryBytes: 32 * 1024 * 1024,
  stackBytes: 1024 * 1024,
  loadMs: 250,
  renderMs: 100,
  invokeMs: 50,
};

/** How many times in a row a render may change state before the sandbox stops it. */
export const MAX_RENDER_PASSES = 25;

export class ScriptError extends Error {
  constructor(
    message: string,
    public phase: 'compile' | 'load' | 'render' | 'invoke' | 'query',
  ) {
    super(message);
  }
}

export type SandboxLog = (
  level: 'log' | 'warn' | 'error',
  message: string,
) => void;

let modulePromise: Promise<QuickJSWASMModule> | undefined;

/**
 * Loads the QuickJS WASM module once. The single-file variant embeds the WASM
 * binary in the JS chunk, so it loads from the plugin's own public path with
 * no extra asset or webpack config.
 */
function loadQuickJS(): Promise<QuickJSWASMModule> {
  modulePromise ??= Promise.all([
    import('quickjs-emscripten-core'),
    import('@jitl/quickjs-singlefile-browser-release-sync'),
  ]).then(([core, variant]) =>
    core.newQuickJSWASMModuleFromVariant(variant.default),
  );
  return modulePromise;
}

async function compile(source: string): Promise<string> {
  const { transform } = await import('sucrase');
  try {
    return transform(source, {
      transforms: ['typescript', 'jsx', 'imports'],
      jsxPragma: 'h',
      jsxFragmentPragma: 'Fragment',
      production: true,
    }).code;
  } catch (e) {
    throw new ScriptError(
      e instanceof Error ? e.message : String(e),
      'compile',
    );
  }
}

/**
 * Runs one dashboard script in its own QuickJS runtime. The VM has no DOM, no
 * network and no host objects: data goes in and out as JSON strings only.
 */
export class ScriptSandbox {
  private constructor(
    private runtime: QuickJSRuntime,
    private context: QuickJSContext,
    private limits: SandboxLimits,
  ) {}

  static async create(
    source: string,
    log: SandboxLog,
    limits = DEFAULT_LIMITS,
  ): Promise<ScriptSandbox> {
    const [quickjs, code] = await Promise.all([loadQuickJS(), compile(source)]);

    const runtime = quickjs.newRuntime();
    runtime.setMemoryLimit(limits.memoryBytes);
    runtime.setMaxStackSize(limits.stackBytes);
    const context = runtime.newContext();

    const hostLog = context.newFunction('__hostLog', (level, message) => {
      const lvl = context.getString(level);
      log(
        lvl === 'warn' || lvl === 'error' ? lvl : 'log',
        context.getString(message).slice(0, 2000),
      );
    });
    context.setProp(context.global, '__hostLog', hostLog);
    hostLog.dispose();

    const sandbox = new ScriptSandbox(runtime, context, limits);
    try {
      sandbox.evalWithBudget(PRELUDE, limits.loadMs, 'load');
      sandbox.call('__load', [code], limits.loadMs, 'load');
    } catch (e) {
      sandbox.dispose();
      throw e;
    }
    return sandbox;
  }

  /**
   * Renders until the render and its effects stop changing state, within one
   * time budget, and returns the last output. Its handlers then take effect.
   */
  render(hostContext: ScriptHostContext): ScriptRenderOutput {
    const contextJson = JSON.stringify(hostContext);
    const ms = this.limits.renderMs;
    return this.withDeadline(ms, () => {
      for (let pass = 1; ; pass++) {
        const json = this.callInBudget('__render', [contextJson], 'render', ms);
        const { settled, ...output } = JSON.parse(
          String(json),
        ) as ScriptRenderOutput & { settled: boolean };
        if (settled) {
          this.callInBudget('__commit', [], 'render', ms);
          return output;
        }
        if (pass === MAX_RENDER_PASSES) {
          throw new ScriptError(
            `The script changed state on each of ${MAX_RENDER_PASSES} renders in a row. Give useEffect the dependencies it reads, so it runs only when they change.`,
            'render',
          );
        }
      }
    });
  }

  /** Calls a handler the script passed as a prop. Returns true when the script changed state. */
  invoke(handlerId: string, args: unknown[]): boolean {
    return Boolean(
      this.call(
        '__invoke',
        [handlerId, JSON.stringify(args)],
        this.limits.invokeMs,
        'invoke',
      ),
    );
  }

  setQueryResult(key: string, result: ScriptQueryResult) {
    this.call(
      '__setQueryResult',
      [key, JSON.stringify(result)],
      this.limits.invokeMs,
      'query',
    );
  }

  dispose() {
    if (this.context.alive) {
      this.context.dispose();
    }
    if (this.runtime.alive) {
      this.runtime.dispose();
    }
  }

  private withDeadline<T>(ms: number, fn: () => T): T {
    const deadline = Date.now() + ms;
    this.runtime.setInterruptHandler(() => Date.now() > deadline);
    try {
      return fn();
    } finally {
      this.runtime.removeInterruptHandler();
    }
  }

  private evalWithBudget(
    code: string,
    ms: number,
    phase: ScriptError['phase'],
  ) {
    const result = this.withDeadline(ms, () =>
      this.context.evalCode(code, 'prelude.js'),
    );
    this.unwrap(result, phase, ms);
  }

  private call(
    name: string,
    args: string[],
    ms: number,
    phase: ScriptError['phase'],
  ): unknown {
    return this.withDeadline(ms, () =>
      this.callInBudget(name, args, phase, ms),
    );
  }

  /** Calls into the VM under the deadline already set; `ms` is for the error message. */
  private callInBudget(
    name: string,
    args: string[],
    phase: ScriptError['phase'],
    ms: number,
  ): unknown {
    const fn = this.context.getProp(this.context.global, name);
    const argHandles = args.map((a) => this.context.newString(a));
    try {
      const result = this.context.callFunction(
        fn,
        this.context.undefined,
        ...argHandles,
      );
      return this.unwrap(result, phase, ms);
    } finally {
      fn.dispose();
      argHandles.forEach((h) => h.dispose());
    }
  }

  private unwrap(
    result: ReturnType<QuickJSContext['evalCode']>,
    phase: ScriptError['phase'],
    ms: number,
  ): unknown {
    if (result.error) {
      const err = this.context.dump(result.error);
      result.error.dispose();
      throw new ScriptError(describeVmError(err, ms), phase);
    }
    const value = this.context.dump(result.value);
    result.value.dispose();
    return value;
  }
}

function describeVmError(err: unknown, ms: number): string {
  if (err && typeof err === 'object') {
    const { name, message, stack } = err as {
      name?: string;
      message?: string;
      stack?: string;
    };
    if (name === 'InternalError' && message === 'interrupted') {
      return `Script ran longer than its ${ms}ms budget and was stopped`;
    }
    if (name === 'InternalError' && message === 'out of memory') {
      return 'Script ran out of memory';
    }
    const text = `${name ?? 'Error'}: ${message ?? ''}`;
    return stack ? `${text}\n${stack}` : text;
  }
  return String(err);
}
