// Runs the oxc React Compiler’s WASM build, the same bindings version
// @acusti/vite-plugin-react-compiler pins, off the main thread: a compile of
// a large file takes 100 ms or more. Per S1 (plans/spike-in-browser-transform.md).
import { createInstance } from '@oxc-transform-react/binding-wasm32-wasip1/workerd';
import wasmURL from '@oxc-transform-react/binding-wasm32-wasip1/wasm?url';

import type { CompileRequest, CompileResponse } from './compiler.js';
import { createCompileQueue } from './compileQueue.js';

// compiled once and shared, since each instance gets its own memory (64 MiB
// to start); fetched again if the download or compile failed
let module: Promise<WebAssembly.Module> | undefined;

function start() {
    if (module == null) {
        const compiling = WebAssembly.compileStreaming(fetch(wasmURL));
        module = compiling;
        compiling.catch(() => {
            if (module === compiling) module = undefined;
        });
    }
    return createInstance(module);
}

const enqueue = createCompileQueue(start, (response: CompileResponse) =>
    self.postMessage(response),
);

self.addEventListener('message', ({ data }: MessageEvent<CompileRequest>) => {
    void enqueue(data);
});
