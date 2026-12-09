// The SVG playground’s worker, from the page’s side. It optimizes an SVG as
// vite-plugin-svg-react’s `optimize: true` does, on OXVG’s WASM build, which
// downloads about 1.2 MB (brotli) the first time it’s needed. And it compiles
// a generated component’s TSX, with the live editor’s transform: sucrase is
// CommonJS, and bundled for the page beside the editor’s copy, it would split
// shared modules out of the entry chunk.
import wasmURL from '@oxvg/wasm/dist/node/oxvg_wasm_bg.wasm?url';

/** a generated component module to compile, as the live editor compiles code */
export type CompileRequest = { code: string; id: number };
export type CompileResult =
    | { compiled: string }
    | { compileError: string }
    /** the worker couldn’t be started (a CSP), or failed to load */
    | { failedToStart: string };
export type OptimizeRequest = {
    /** the SVG’s path, which names it in errors and feeds its id prefix */
    filePath: string;
    id: number;
    svg: string;
};
export type OptimizeResponse = OptimizeResult & { id: number };
export type OptimizeResult =
    /**
     * OXVG’s WASM build trapped on the SVG (where napi might not), which says
     * nothing about whether the SVG is valid
     */
    | { crashed: string }
    /** OXVG rejected the SVG, with the plugin’s message */
    | { error: string }
    /** the worker couldn’t be started (a CSP), or failed to load */
    | { failedToStart: string }
    | { optimized: string }
    /**
     * OXVG’s WASM didn’t load (offline, or its request blocked) in a worker
     * that runs, and compiles without it
     */
    | { unavailable: string };
export type WorkerRequest = CompileRequest | OptimizeRequest;

// what the worker can answer with
type WorkerResult = CompileResult | OptimizeResult;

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
// each request the worker hasn’t answered, kept so a replacement can take it
const pending = new Map<
    number,
    { request: WorkerRequest; resolve: (result: WorkerResult) => void }
>();

function getWorker() {
    if (worker != null) return worker;
    const current = new Worker(new URL('optimizer.worker.ts', import.meta.url), {
        name: 'svg-optimizer',
        type: 'module',
    });
    worker = current;
    current.addEventListener(
        'message',
        ({ data }: MessageEvent<WorkerResult & { id: number }>) => {
            // a worker already replaced can still have answers on their way,
            // which mustn’t settle or replace its successor
            if (current !== worker) return;
            const { id, ...result } = data;
            pending.get(id)?.resolve(result);
            pending.delete(id);
            // Its OXVG either failed to load, and would stay failed, or
            // trapped, and can’t be trusted with another SVG. A fresh worker takes the
            // requests it still holds, compiles among them.
            if ('unavailable' in result || 'crashed' in result) replaceWorker();
        },
    );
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

function replaceWorker() {
    worker?.terminate();
    worker = undefined;
    for (const { request } of pending.values()) getWorker().postMessage(request);
}

function send<Result extends WorkerResult>(request: WorkerRequest): Promise<Result> {
    return new Promise((resolve) => {
        pending.set(request.id, {
            request,
            resolve: resolve as (result: WorkerResult) => void,
        });
        try {
            getWorker().postMessage(request);
        } catch (error) {
            // a worker that can’t even be constructed (a CSP, say)
            pending.delete(request.id);
            resolve({ failedToStart: String(error) } as Result);
        }
    });
}

function settleAll(result: { failedToStart: string }) {
    for (const { resolve } of pending.values()) resolve(result);
    pending.clear();
    worker?.terminate();
    worker = undefined;
}

/** compiles a generated component’s TSX, as the live editor compiles code */
export function compile(code: string): Promise<CompileResult> {
    return send({ code, id: nextId++ });
}

/** optimizes an SVG as the plugin’s `optimize: true` does */
export function optimize(svg: string, filePath: string): Promise<OptimizeResult> {
    return send({ filePath, id: nextId++, svg });
}
