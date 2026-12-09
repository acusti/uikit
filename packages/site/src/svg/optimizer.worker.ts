// The SVG playground’s work off the main thread (optimizer.ts says why):
// vite-plugin-svg-react’s optimizer, its own source with OXVG’s WASM build
// in place of napi (scripts/svg-react-browser.mjs), loaded only for the
// first SVG to optimize; and the live editor’s transform, for a visitor’s
// generated component.
import {
    createOptimizer,
    type Optimizer,
} from '../../../vite-plugin-svg-react/src/optimize.js';
import { OXVGRejection } from './napi.js';
import { transformModule } from '../live/transform.js';
import type {
    CompileRequest,
    CompileResult,
    OptimizeRequest,
    OptimizeResponse,
    WorkerRequest,
} from './optimizer.js';

// the root the plugin hashes a file’s path against for its id prefix: a
// visitor’s file sits directly under it, so the hash is of its name
const ROOT = '/';

let optimizer: Promise<Optimizer> | undefined;

self.addEventListener('message', ({ data }: MessageEvent<WorkerRequest>) => {
    if ('code' in data) {
        self.postMessage(compile(data));
        return;
    }
    void respond(data).then((response) => self.postMessage(response));
});

function compile({ code, id }: CompileRequest): CompileResult & { id: number } {
    try {
        return { compiled: transformModule(code), id };
    } catch (error) {
        return {
            compileError: error instanceof Error ? error.message : String(error),
            id,
        };
    }
}

async function respond({
    filePath,
    id,
    svg,
}: OptimizeRequest): Promise<OptimizeResponse> {
    optimizer ??= createOptimizer(true, ROOT);
    let optimize: Optimizer;
    try {
        optimize = await optimizer;
    } catch (error) {
        // The plugin’s message advises installing @oxvg/napi, which is no
        // help here, so this reports its cause: the fetch or the wasm that
        // failed. A failed module stays failed in this worker, so the client
        // starts another for the next request.
        const cause = error instanceof Error && error.cause != null ? error.cause : error;
        return { failedToStart: String(cause), id };
    }
    try {
        return { id, optimized: optimize(svg, `${ROOT}${filePath}`) };
    } catch (error) {
        // the plugin keeps what OXVG threw as the cause, and anything but
        // a rejection leaves the instance broken (napi.ts)
        const cause = error instanceof Error ? error.cause : undefined;
        if (cause instanceof OXVGRejection) {
            return { error: error instanceof Error ? error.message : String(error), id };
        }
        return { crashed: String(cause), id };
    }
}
