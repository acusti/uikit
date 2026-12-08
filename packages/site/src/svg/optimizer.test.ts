// The playground’s optimizer against the plugin’s. Its worker is bundled as
// the site ships it (the plugin’s source, the stand-ins, and OXVG’s WASM
// node build) and run in Node, behind the client the page calls.
import { readFileSync } from 'node:fs';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { build, type Rolldown } from 'vite';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { createOptimizer } from '../../../vite-plugin-svg-react/src/optimize.js';
import svgReactBrowser from '../../scripts/svg-react-browser.mjs';
import { CORPUS } from './corpus.js';
import { optimize, type OptimizeResult } from './optimizer.js';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

let outDir: string;
let workerFileName: string;
let workerCount = 0;
// what the worker’s fetch gets: the site serving the build’s files, or not
let isOnline = true;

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
            postMessage: (data: unknown) =>
                this.dispatchEvent(new MessageEvent('message', { data })),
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
    // the client as the entry, so its worker is bundled as the site’s are:
    // on its own, with vite.config.js’s worker options
    const output = (await build({
        build: {
            outDir: buildDirectory,
            rolldownOptions: { input: join(root, 'src/svg/optimizer.ts') },
            target: 'esnext',
        },
        configFile: false,
        logLevel: 'warn',
        plugins: [svgReactBrowser({ root })],
        root,
        worker: { format: 'es', plugins: () => [svgReactBrowser({ root })] },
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

afterAll(async () => {
    vi.unstubAllGlobals();
    await rm(outDir, { force: true, recursive: true });
});

describe('the SVG playground’s optimizer', () => {
    it('runs the @oxvg/wasm that matches the @oxvg/napi the plugin is tested with', () => {
        // @oxvg/wasm doesn’t export its package.json
        const read = (file: string) =>
            (JSON.parse(readFileSync(file, 'utf8')) as { version: string }).version;
        expect(
            read(
                join(dirname(require.resolve('@oxvg/wasm/server')), '../../package.json'),
            ),
        ).toBe(read(require.resolve('@oxvg/napi/package.json')));
    });

    it('says why OXVG didn’t load, and loads it on the next try', async () => {
        isOnline = false;
        const svg = '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1"/></svg>';
        expect(await optimize(svg, 'offline.svg')).toEqual({
            failedToStart: expect.stringContaining('OXVG’s wasm failed to load: 503'),
        });
        isOnline = true;
        expect(await optimize(svg, 'offline.svg')).toEqual({
            optimized: '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1"/></svg>',
        });
    });

    it('gives the plugin’s output on napi, errors included', async () => {
        // the plugin’s own source, run in Node, where it loads @oxvg/napi,
        // with the root the worker uses
        const optimizeWithNapi = await createOptimizer(true, '/');
        for (const { name, svg } of CORPUS) {
            let expected: OptimizeResult;
            try {
                expected = { optimized: optimizeWithNapi(svg, `/${name}`) };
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
