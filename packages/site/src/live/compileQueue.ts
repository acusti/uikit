// The worker’s request loop, apart from the worker so it can be tested: one
// compile at a time on one instance of the bindings, and a fresh instance
// after any failure, since Rust’s state after a panic is undefined (S1,
// finding 8). Every request gets exactly one response.
import type {
    OxcError,
    TransformOptions,
} from '@oxc-transform-react/binding-wasm32-wasip1';

import type { CompileRequest, CompileResponse } from './compiler.js';

/** the part of an instance of the bindings the loop uses */
export type CompilerInstance = {
    dispose(): Promise<void>;
    exports: {
        transformSync(
            filename: string,
            source: string,
            options: TransformOptions,
        ): { code: string; errors: Array<OxcError>; fatal: boolean };
    };
};

export function createCompileQueue(
    start: () => Promise<CompilerInstance>,
    respond: (response: CompileResponse) => void,
) {
    // started on the first request, and again on the next one after a start
    // that failed: retrying straight away would likely fail the same way
    // (offline, say) and hand the visitor’s next try that stale failure
    let instance: Promise<CompilerInstance> | undefined;

    async function compile({ id, options, source }: CompileRequest) {
        let current: CompilerInstance | undefined;
        try {
            instance ??= start();
            try {
                current = await instance;
            } catch (error) {
                instance = undefined;
                respond({ failedToStart: String(error), id });
                return;
            }
            const { code, errors, fatal } = current.exports.transformSync(
                'Example.tsx',
                source,
                options,
            );
            respond({ code, errors, fatal, id });
        } catch (error) {
            // a compiler panic, after which Rust’s state is undefined: report
            // it, and start a fresh instance now, since the module is fine
            respond({ crashed: String(error), id });
            instance = start();
            // a failure here is reported to the request that awaits it
            instance.catch(() => undefined);
            await current?.dispose().catch(() => undefined);
        }
    }

    // one request at a time, so none runs on an instance a crash has
    // replaced; compile never rejects, and the catch keeps the chain alive
    let queue = Promise.resolve();
    return (request: CompileRequest) => {
        queue = queue.then(() => compile(request)).catch(() => undefined);
        return queue;
    };
}
