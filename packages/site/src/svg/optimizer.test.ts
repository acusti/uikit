// The playground’s optimizer against the plugin’s. Its worker is bundled as
// the site ships it (the plugin’s source, the stand-ins, and OXVG’s WASM
// node build) and run in Node, behind the client the page calls.
import { readFileSync } from 'node:fs';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { build, loadConfigFromFile, type Rolldown } from 'vite';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createOptimizer } from '../../../vite-plugin-svg-react/src/optimize.js';
import svgReactBrowser from '../../scripts/svg-react-browser.mjs';
import { CORPUS } from './corpus.js';
import type {
    compile as Compile,
    optimize as Optimize,
    OptimizeResult,
} from './optimizer.js';
import { transformModule } from '../live/transform.js';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

let outDir: string;
let workerFileName: string;
let workerCount = 0;
// what the worker’s fetch gets: the site serving the build’s files, or not
let isOnline = true;
// called as the worker posts each answer, before the page receives it
let onAnswer: ((data: unknown) => void) | undefined;

// A Worker that runs the built worker in this thread. Each starts from its
// own copy of the build’s scripts, since a module that failed stays failed,
// and the client replaces a worker whose OXVG failed to load. The worker
// reads the global `self` when it posts, so only one runs at a time.
type Listener = (event: { data: unknown }) => void;

class BuiltWorker extends EventTarget {
    #listener: Listener | undefined;
    #loading: Promise<void>;

    constructor() {
        super();
        vi.stubGlobal('self', {
            addEventListener: (type: string, listener: Listener) => {
                if (type === 'message') this.#listener = listener;
            },
            // in a task of its own, as a real worker’s message arrives
            postMessage: (data: unknown) => {
                onAnswer?.(data);
                setTimeout(() =>
                    this.dispatchEvent(new MessageEvent('message', { data })),
                );
            },
        });
        const directory = join(outDir, `worker-${workerCount++}`);
        this.#loading = cp(join(outDir, 'build'), directory, {
            filter: (source) => !source.endsWith('.wasm'),
            recursive: true,
        }).then(async () => {
            await import(
                /* @vite-ignore */ pathToFileURL(join(directory, workerFileName)).href
            );
        });
    }

    postMessage(data: unknown) {
        void this.#loading.then(() => this.#listener?.({ data }));
    }

    terminate() {
        this.#listener = undefined;
    }
}

beforeAll(async () => {
    outDir = await mkdtemp(join(tmpdir(), 'svg-optimizer-'));
    const buildDirectory = join(outDir, 'build');
    // the client as the entry, so its worker is bundled as the site’s are,
    // with vite.config.js’s worker options; the rest of the site’s plugins
    // have no part in this build
    const { config } = (await loadConfigFromFile(
        { command: 'build', mode: 'production' },
        join(root, 'vite.config.js'),
    ))!;
    const output = (await build({
        build: {
            emptyOutDir: true,
            outDir: buildDirectory,
            rolldownOptions: { input: join(root, 'src/svg/optimizer.ts') },
            target: 'esnext',
        },
        configFile: false,
        logLevel: 'warn',
        plugins: [svgReactBrowser({ root })],
        root,
        worker: config.worker,
    })) as Rolldown.RolldownOutput;
    await writeFile(join(buildDirectory, 'package.json'), '{"type":"module"}');
    workerFileName = output.output.find((file) =>
        /^assets\/optimizer\.worker-[\w-]+\.js$/.test(file.fileName),
    )!.fileName;

    // the network is the boundary: the worker fetches its wasm from the site
    vi.stubGlobal('fetch', async (url: string) =>
        isOnline
            ? new Response(await readFile(join(buildDirectory, url)))
            : new Response(null, { status: 503, statusText: 'Service Unavailable' }),
    );
    vi.stubGlobal('Worker', BuiltWorker);
}, 60_000);

// the client, fresh for each test: no worker yet, and so none left over
// from the test before, whose answers would go to this test’s `self`
let compile: typeof Compile;
let optimize: typeof Optimize;
beforeEach(async () => {
    vi.resetModules();
    ({ compile, optimize } = await import('./optimizer.js'));
});

afterAll(async () => {
    vi.unstubAllGlobals();
    await rm(outDir, { force: true, recursive: true });
});

describe('the SVG playground’s optimizer', () => {
    it('runs the @oxvg/wasm that matches the @oxvg/napi the plugin is tested with', () => {
        // @oxvg/wasm doesn’t export its package.json, and napi is read as the
        // plugin resolves it, not the site’s own copy
        const pluginRequire = createRequire(
            join(root, '../vite-plugin-svg-react/package.json'),
        );
        const read = (file: string) =>
            (JSON.parse(readFileSync(file, 'utf8')) as { version: string }).version;
        expect(
            read(
                join(dirname(require.resolve('@oxvg/wasm/server')), '../../package.json'),
            ),
        ).toBe(read(pluginRequire.resolve('@oxvg/napi/package.json')));
    });

    it('compiles a component module as the live editor does', async () => {
        const code = [
            "import type { SVGProps } from 'react';",
            'const SvgA = (props: SVGProps<SVGSVGElement>) => <svg {...props}><path d="M0 0" /></svg>;',
            'export default SvgA;',
        ].join('\n');
        expect(await compile(code)).toEqual({ compiled: transformModule(code) });
        // without sucrase’s file name and position, as the live editor shows it
        expect(await compile('const = ;')).toEqual({ compileError: 'Unexpected token' });
    });

    it('compiles without loading OXVG', async () => {
        // offline, a compile still works: OXVG loads only to optimize
        isOnline = false;
        expect(await compile('export default 1;')).toHaveProperty('compiled');
        isOnline = true;
    });

    it('says why OXVG didn’t load, and loads it on the next try', async () => {
        isOnline = false;
        const svg = '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1"/></svg>';
        // the worker itself started: only OXVG is missing
        expect(await optimize(svg, 'offline.svg')).toEqual({
            unavailable: expect.stringContaining('OXVG’s wasm failed to load: 503'),
        });
        isOnline = true;
        expect(await optimize(svg, 'offline.svg')).toEqual({
            optimized: '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1"/></svg>',
        });
    });

    it('compiles what the worker holds when its OXVG fails to load', async () => {
        // a compile sent as the failure is on its way to the page, as when a
        // visitor turns optimize off while the wasm is failing to load
        isOnline = false;
        let compiled: Promise<unknown> | undefined;
        onAnswer = (data) => {
            if (typeof data === 'object' && data != null && 'unavailable' in data) {
                onAnswer = undefined;
                compiled = compile('export default 1;');
            }
        };
        const svg = '<svg xmlns="http://www.w3.org/2000/svg"/>';
        expect(await optimize(svg, 'offline.svg')).toHaveProperty('unavailable');
        isOnline = true;
        expect(await compiled).toHaveProperty('compiled');
    });

    it('keeps a failed worker’s late answers from failing its replacement', async () => {
        // both requests reach a worker that fails, so its second failure
        // arrives after the first has already replaced it
        isOnline = false;
        const svg = '<svg xmlns="http://www.w3.org/2000/svg"/>';
        const failures = [optimize(svg, 'a.svg'), optimize(svg, 'b.svg')];
        await failures[0];
        isOnline = true;
        const retry = optimize(svg, 'c.svg');
        await Promise.all(failures);
        expect(await retry).toEqual({ optimized: svg });
    });

    // each nests deep enough to trap the WASM build, in each of the two
    // ways deep nesting can: past its shadow stack in the wasm (a
    // RuntimeError), and past the JS stack (a RangeError); napi optimizes
    // the first and segfaults on the second, so neither belongs in the
    // parity corpus
    it.each([
        { depth: 500, kind: 'RuntimeError' },
        { depth: 20_000, kind: 'RangeError' },
    ])(
        'replaces a worker whose OXVG trapped with a $kind, with the requests it held',
        async ({ depth, kind }) => {
            const deep = `<svg xmlns="http://www.w3.org/2000/svg">${'<g>'.repeat(depth)}<path d="M0 0h1"/>${'</g>'.repeat(depth)}</svg>`;
            const svg = '<svg xmlns="http://www.w3.org/2000/svg"/>';
            const [crashed, queued] = await Promise.all([
                optimize(deep, 'deep.svg'),
                optimize(svg, 'queued.svg'),
            ]);
            expect(crashed).toEqual({ crashed: expect.stringContaining(kind) });
            expect(queued).toEqual({ optimized: svg });
            expect(await optimize(svg, 'next.svg')).toEqual({ optimized: svg });
        },
    );

    it('gives the plugin’s output on napi, errors included', async () => {
        // the plugin’s own source, run in Node, where it loads @oxvg/napi,
        // with the root the worker uses
        const optimizeWithNAPI = await createOptimizer(true, '/');
        for (const { name, svg } of CORPUS) {
            let expected: OptimizeResult;
            try {
                expected = { optimized: optimizeWithNAPI(svg, `/${name}`) };
            } catch (error) {
                expected = { error: (error as Error).message };
            }
            expect({ name, result: await optimize(svg, name) }).toEqual({
                name,
                result: expected,
            });
        }
    });

    it('covers both outcomes', async () => {
        // a corpus OXVG accepted whole, or rejected whole, would let a
        // binding that only ever throws, or never does, pass the test above
        const results = await Promise.all(
            CORPUS.map(({ name, svg }) => optimize(svg, name)),
        );
        expect(results.filter((result) => 'optimized' in result).length).toBeGreaterThan(
            10,
        );
        expect(results.filter((result) => 'error' in result).length).toBeGreaterThan(5);
    });
});
