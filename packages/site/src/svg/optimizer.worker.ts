// runs vite-plugin-svg-react’s optimizer, its own source with OXVG’s WASM
// build in place of napi (scripts/svg-react-browser.mjs), off the main
// thread: the wasm is large to compile, and a big SVG takes a while to
// optimize
import {
    createOptimizer,
    type Optimizer,
} from '../../../vite-plugin-svg-react/src/optimize.js';
import type { OptimizeRequest, OptimizeResponse } from './optimizer.js';

// the root the plugin hashes a file’s path against for its id prefix: a
// visitor’s file sits directly under it, so the hash is of its name
const ROOT = '/';

let optimizer: Promise<Optimizer> | undefined;

self.addEventListener('message', ({ data }: MessageEvent<OptimizeRequest>) => {
    void respond(data).then((response) => self.postMessage(response));
});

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
        // the plugin keeps what OXVG threw as the cause
        const cause = error instanceof Error ? error.cause : undefined;
        if (isTrap(cause)) return { crashed: String(cause), id };
        return { error: error instanceof Error ? error.message : String(error), id };
    }
}

// OXVG’s own rejections reach the stand-in as strings, which it wraps in an
// Error; a panic or an out-of-bounds access in the wasm is a RuntimeError,
// and a recursion too deep for the JS stack a RangeError. After either, the
// instance’s state is undefined, so the client replaces this worker.
const isTrap = (error: unknown) =>
    error instanceof WebAssembly.RuntimeError || error instanceof RangeError;
