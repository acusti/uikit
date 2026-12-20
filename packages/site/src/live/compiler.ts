// The live “Compiled” tab’s compiler: what @acusti/vite-plugin-react-compiler
// emits for a source, with the plugin’s own options plus reportDiagnostics, so
// the tab can also say why a component wasn’t memoized. The sources the site
// ships were compiled when it was built (precompiled.ts); anything else
// starts the WASM worker, which downloads about 1.2 MB the first time.
import type {
    OxcError,
    TransformOptions,
} from '@oxc-transform-react/binding-wasm32-wasip1';
import wasmURL from '@oxc-transform-react/binding-wasm32-wasip1/wasm?url';

import type { Segment } from '../Highlighted.js';

export type CompileRequest = { id: number; options: TransformOptions; source: string };
export type CompileResponse = CompileResult & { id: number };
export type CompileResult =
    | {
          code: string;
          errors: Array<OxcError>;
          fatal: boolean;
          /** the code, highlighted: precompiled output comes with it */
          highlighted?: ReadonlyArray<Segment>;
      }
    | { crashed: string }
    /** the compiler couldn’t be loaded or started (offline, a CSP) */
    | { failedToStart: string };

// what vite.config.js compiles with, defined there: the plugin’s options
// plus reportDiagnostics, so the tab compiles as the site’s own build does
declare const __COMPILER_TRANSFORM_OPTIONS__: TransformOptions;

/** the options the plugin compiles with, plus its diagnostics */
export const TRANSFORM_OPTIONS: TransformOptions = __COMPILER_TRANSFORM_OPTIONS__;

let isPrefetched = false;

/**
 * Prefetches the compiler’s wasm at idle priority, for code the build didn’t
 * compile, before it needs compiling. Two callers ask for it:
 * - the Compiled tab, when a visitor points at or focuses it with such code
 *   in the editor, so one who never does, or does so only on the example as
 *   forked, never downloads it
 * - the compiler demo’s editor, on the first edit that differs from its
 *   example, since its compiled pane is always on screen
 */
export function prefetchCompiler() {
    if (isPrefetched || typeof document === 'undefined') return;
    isPrefetched = true;
    const link = document.createElement('link');
    link.rel = 'prefetch';
    link.href = wasmURL;
    document.head.append(link);
}

let worker: Worker | undefined;
let nextId = 0;
const pending = new Map<number, (result: CompileResult) => void>();

function getWorker() {
    if (worker != null) return worker;
    worker = new Worker(new URL('compiler.worker.ts', import.meta.url), {
        name: 'react-compiler',
        type: 'module',
    });
    worker.addEventListener('message', ({ data }: MessageEvent<CompileResponse>) => {
        const { id, ...result } = data;
        pending.get(id)?.(result);
        pending.delete(id);
    });
    // a worker that fails to load at all never answers: settle everything
    worker.addEventListener('error', (event) => {
        event.preventDefault();
        for (const resolve of pending.values()) {
            resolve({
                failedToStart: event.message || 'The compiler’s worker didn’t load.',
            });
        }
        pending.clear();
        worker?.terminate();
        worker = undefined;
    });
    return worker;
}

/** compiles a source: from the build’s output when it has it, or in the worker */
export async function compile(source: string): Promise<CompileResult> {
    // its own chunk, so the editor doesn’t carry every precompiled source
    const { getPrecompiled } = await import('./precompiled.js');
    const built = getPrecompiled(source);
    if (built != null) return built;
    const id = nextId++;
    return new Promise((resolve) => {
        pending.set(id, resolve);
        const request: CompileRequest = { id, options: TRANSFORM_OPTIONS, source };
        try {
            getWorker().postMessage(request);
        } catch (error) {
            // a worker that can’t even be constructed (a CSP, say)
            pending.delete(id);
            resolve({ failedToStart: String(error) });
        }
    });
}
