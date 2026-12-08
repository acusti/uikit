// The SVG playground’s optimizer: what vite-plugin-svg-react’s `optimize:
// true` makes of an SVG, run in a worker on OXVG’s WASM build, which
// downloads about 1.2 MB (brotli) the first time.
import wasmURL from '@oxvg/wasm/dist/node/oxvg_wasm_bg.wasm?url';

export type OptimizeRequest = {
    /** the SVG’s path, which names it in errors and feeds its id prefix */
    filePath: string;
    id: number;
    svg: string;
};
export type OptimizeResponse = OptimizeResult & { id: number };
export type OptimizeResult =
    /** OXVG rejected the SVG, with the plugin’s message */
    | { error: string }
    /** the optimizer couldn’t be loaded or started (offline, a CSP) */
    | { failedToStart: string }
    | { optimized: string };

let isPrefetched = false;

/** prefetches OXVG’s wasm at idle priority, once a visitor looks set to need it */
export function prefetchOptimizer() {
    if (isPrefetched || typeof document === 'undefined') return;
    isPrefetched = true;
    const link = document.createElement('link');
    link.rel = 'prefetch';
    link.href = wasmURL;
    document.head.append(link);
}

let worker: undefined | Worker;
let nextId = 0;
const pending = new Map<number, (result: OptimizeResult) => void>();

function getWorker() {
    if (worker != null) return worker;
    const current = new Worker(new URL('optimizer.worker.ts', import.meta.url), {
        name: 'svg-optimizer',
        type: 'module',
    });
    worker = current;
    current.addEventListener('message', ({ data }: MessageEvent<OptimizeResponse>) => {
        // a worker already replaced can still have answers on their way,
        // which mustn’t settle or replace its successor
        if (current !== worker) return;
        const { id, ...result } = data;
        pending.get(id)?.(result);
        pending.delete(id);
        // its OXVG failed to load, and would stay failed: the next request
        // starts a fresh worker
        if ('failedToStart' in result) settleAll(result);
    });
    // a worker that fails to load at all never answers: settle everything
    current.addEventListener('error', (event) => {
        event.preventDefault();
        if (current !== worker) return;
        settleAll({
            failedToStart: event.message || 'The optimizer’s worker didn’t load.',
        });
    });
    return current;
}

function settleAll(result: OptimizeResult) {
    for (const resolve of pending.values()) resolve(result);
    pending.clear();
    worker?.terminate();
    worker = undefined;
}

/** optimizes an SVG as the plugin’s `optimize: true` does */
export function optimize(svg: string, filePath: string): Promise<OptimizeResult> {
    const id = nextId++;
    return new Promise((resolve) => {
        pending.set(id, resolve);
        const request: OptimizeRequest = { filePath, id, svg };
        try {
            getWorker().postMessage(request);
        } catch (error) {
            // a worker that can’t even be constructed (a CSP, say)
            pending.delete(id);
            resolve({ failedToStart: String(error) });
        }
    });
}
