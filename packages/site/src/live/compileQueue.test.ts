import { describe, expect, it, vi } from 'vitest';

import type { CompileResponse } from './compiler.js';
import { type CompilerInstance, createCompileQueue } from './compileQueue.js';

function createInstance(name: string): CompilerInstance {
    return {
        dispose: () => Promise.resolve(),
        exports: {
            transformSync(_filename, source) {
                // a panic, as the WASM build reports one
                if (source === 'panic') throw new Error('RuntimeError: unreachable');
                return { code: `${name}: ${source}`, errors: [], fatal: false };
            },
        },
    };
}

function setUp(starts: Array<() => Promise<CompilerInstance>>) {
    const responses: Array<CompileResponse> = [];
    const start = vi.fn<() => Promise<CompilerInstance>>(() => starts.shift()!());
    const enqueue = createCompileQueue(start, (response) => responses.push(response));
    return { enqueue, responses, start };
}

describe('createCompileQueue', () => {
    it('starts a fresh instance after a panic, and answers every request', async () => {
        const first = createInstance('first');
        const dispose = vi.spyOn(first, 'dispose');
        const { enqueue, responses, start } = setUp([
            () => Promise.resolve(first),
            () => Promise.resolve(createInstance('second')),
        ]);
        const options = {};
        void enqueue({ id: 1, options, source: 'a' });
        void enqueue({ id: 2, options, source: 'panic' });
        await enqueue({ id: 3, options, source: 'b' });
        expect(responses).toEqual([
            { code: 'first: a', errors: [], fatal: false, id: 1 },
            { crashed: 'Error: RuntimeError: unreachable', id: 2 },
            { code: 'second: b', errors: [], fatal: false, id: 3 },
        ]);
        expect(start).toHaveBeenCalledTimes(2);
        expect(dispose).toHaveBeenCalledOnce();
    });

    it('starts again on the next request after a start that failed', async () => {
        const offline = () => Promise.reject(new TypeError('Failed to fetch'));
        const { enqueue, responses, start } = setUp([
            offline,
            offline,
            () => Promise.resolve(createInstance('online')),
        ]);
        await enqueue({ id: 1, options: {}, source: 'a' });
        // no start until the next request: one now would fail the same way
        expect(start).toHaveBeenCalledOnce();
        await enqueue({ id: 2, options: {}, source: 'b' });
        await enqueue({ id: 3, options: {}, source: 'c' });
        expect(responses).toEqual([
            { failedToStart: 'TypeError: Failed to fetch', id: 1 },
            { failedToStart: 'TypeError: Failed to fetch', id: 2 },
            { code: 'online: c', errors: [], fatal: false, id: 3 },
        ]);
    });
});
