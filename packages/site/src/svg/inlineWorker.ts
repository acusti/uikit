// For tests: a Worker that answers the SVG playground’s requests in this
// thread, since a test environment can’t start the real one. It compiles
// with the worker’s own compileModule, and answers an optimize request
// however the test says; optimizer.test.ts runs the real worker against napi.
import { compileModule } from './compile.js';
import type { OptimizeRequest, OptimizeResult, WorkerRequest } from './optimizer.js';

export function createInlineWorker(
    optimize: (request: OptimizeRequest) => OptimizeResult = ({ svg }) => ({
        optimized: svg,
    }),
) {
    return class InlineWorker extends EventTarget {
        postMessage(request: WorkerRequest) {
            const result =
                'code' in request ? compileModule(request.code) : optimize(request);
            // in a task of its own, as a real worker’s message arrives
            setTimeout(() =>
                this.dispatchEvent(
                    new MessageEvent('message', { data: { ...result, id: request.id } }),
                ),
            );
        }

        terminate = () => undefined;
    };
}
