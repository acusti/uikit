// The site’s performance budget, which the build enforces once every page is
// prerendered: the JavaScript a page loads before it’s interactive, and the
// chunks that load on demand. Sizes are the emitted files, gzipped.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

import { getChunkFiles } from './manifest.mjs';

/**
 * Limits in kB (1,000 bytes), gzipped:
 *
 * 1. `entry`: the entry chunk and the chunks it imports, which every page loads.
 * 2. `page`: all a page’s scripts, its entry and module preloads together.
 * 3. `lazy`: what loads on demand, each named by one of:
 *    - `module`: a dynamically imported module’s path from the site root (as
 *      the build manifest names it), measured with the chunks it imports
 *      that the entry doesn’t
 *    - `files`: a pattern for files from the client build’s root: those
 *      outside the manifest, such as a worker, or a chunk to measure without
 *      the ones it imports, when its page has already loaded them
 *
 *    A chunk that grows a lot but rarely loads belongs here rather than in
 *    an entry every visitor pays for.
 */
export const BUDGET = {
    entry: 85,
    lazy: [
        // CodeMirror, sucrase and the live editor, on the first “Edit code”
        { kB: 235, module: 'src/live/LiveEditor.tsx', name: 'live editor' },
        // The code that makes and opens a Playground’s share link. A pattern,
        // because a module line would also count the chunks it imports, and
        // its page has already loaded those.
        { files: /^assets\/shareLink-[\w-]+\.js$/, kB: 5, name: 'share link' },
        // the compiler demo’s editor, which shares CodeMirror with the live one
        {
            kB: 160,
            module: 'src/demos/compiler/ExampleEditor.tsx',
            name: 'compiler demo editor',
        },
        // the Compiled tab’s React Compiler, for code the build didn’t compile
        {
            files: /^assets\/compiler\.worker-[\w-]+\.js$/,
            kB: 65,
            name: 'compiler worker',
        },
        {
            files: /^assets\/transform-react\.wasm32-wasip1-[\w-]+\.wasm$/,
            kB: 1850,
            name: 'compiler binary',
        },
        // the SVG playground’s pipeline for a visitor’s own SVG, with the
        // Lezer chunk it shares with the editors
        { kB: 75, module: 'src/svg/visitor.ts', name: 'SVG playground pipeline' },
        // its worker, with sucrase and the chunks of OXVG’s glue it loads to
        // optimize (`server` is the glue’s own name for its node build)
        {
            files: /^assets\/(?:optimizer\.worker|oxvg|_virtual_oxvg-wasm-bytes|napi|server)-[\w-]+\.js$/,
            kB: 60,
            name: 'SVG playground worker',
        },
        // OXVG, the first time a visitor’s SVG is optimized
        {
            files: /^assets\/oxvg_wasm_bg-[\w-]+\.wasm$/,
            kB: 2200,
            name: 'SVG optimizer binary',
        },
    ],
    page: 141,
};

/** @typedef {import('./manifest.mjs').Manifest} Manifest */
/** @typedef {{ bytes: number, limit: number, name: string, over: boolean }} Result */

/**
 * the scripts a prerendered page loads: its module scripts and module preloads
 * @param {string} html
 * @returns {Array<string>}
 */
export function getPageScripts(html) {
    const scripts = new Set();
    for (const [tag] of html.matchAll(/<(?:script|link)\b[^>]*>/g)) {
        const isModule = tag.startsWith('<script')
            ? /\btype="module"/.test(tag)
            : /\brel="modulepreload"/.test(tag);
        if (!isModule) continue;
        const url = /\b(?:src|href)="([^"]+)"/.exec(tag)?.[1];
        if (url != null) scripts.add(url);
    }
    return [...scripts];
}

/**
 * Measures the build against a budget (BUDGET unless given one): a result
 * for each measure, marked `over` when it exceeds its limit. It throws for
 * a lazy line that matches nothing, and for any script or WASM file the
 * build emitted that no measure counts, which would otherwise go
 * unmeasured.
 * @param {{ budget?: typeof BUDGET, clientDirectory: string, entryKey: string, manifest: Manifest, pages: Array<{ html: string, path: string }> }} options
 * @returns {Promise<Array<Result>>}
 */
export async function measureBudget({
    budget = BUDGET,
    clientDirectory,
    entryKey,
    manifest,
    pages,
}) {
    const sizes = new Map();
    const measure = async (files) => {
        let total = 0;
        for (const file of files) {
            counted.add(file);
            if (!sizes.has(file)) {
                const contents = await readFile(join(clientDirectory, file));
                sizes.set(file, gzipSync(contents).length);
            }
            total += sizes.get(file);
        }
        return total;
    };

    // every file some measure counts, so one that none does can fail the build
    const counted = new Set();
    const results = [];
    const check = (name, bytes, limitKB) => {
        // in bytes, without a fraction that kB × 1000 can leave
        const limit = Math.round(limitKB * 1000);
        results.push({ bytes, limit, name, over: bytes > limit });
    };

    const entryFiles = getChunkFiles(manifest, entryKey);
    check('entry', await measure(entryFiles), budget.entry);
    for (const page of pages) {
        const files = getPageScripts(page.html).map((url) => url.replace(/^\//, ''));
        check(`page ${page.path}`, await measure(files), budget.page);
    }
    const emitted = (await readdir(join(clientDirectory, 'assets'))).map(
        (name) => `assets/${name}`,
    );
    for (const item of budget.lazy) {
        let files;
        if (item.module == null) {
            files = emitted.filter((file) => item.files.test(file));
            // a renamed file would otherwise pass unmeasured
            if (files.length === 0) {
                throw new Error(`No file the build emitted matches ${item.files}`);
            }
        } else {
            files = getChunkFiles(manifest, item.module).filter(
                (file) => !entryFiles.includes(file),
            );
            if (files.length === 0) {
                throw new Error(`${item.module} loads nothing beyond the entry`);
            }
        }
        check(`lazy ${item.name}`, await measure(files), item.kB);
    }

    const byFile = new Map(
        Object.entries(manifest).map(([key, chunk]) => [chunk.file, key]),
    );
    const uncounted = emitted
        .filter((file) => /\.(?:js|wasm)$/.test(file) && !counted.has(file))
        .map((file) => byFile.get(file) ?? file);
    if (uncounted.length > 0) {
        throw new Error(
            `Scripts no measure counts need a line in BUDGET.lazy (scripts/budget.mjs): a module line for a chunk, a files pattern for a worker or WASM: ${uncounted.join(', ')}`,
        );
    }
    return results;
}

/**
 * measures the build and reports it, throwing if anything is over budget
 * @param {Parameters<typeof measureBudget>[0]} options
 */
export async function enforceBudget(options) {
    const results = await measureBudget(options);
    console.log(`\nPerformance budget (gzip):\n${results.map(formatResult).join('\n')}`);
    const over = results.filter((result) => result.over);
    if (over.length > 0) {
        throw new Error(
            `The build is over its performance budget (scripts/budget.mjs):\n${over.map(formatResult).join('\n')}`,
        );
    }
}

/**
 * a measure as one line of the build’s report
 * @param {Result} result
 */
export function formatResult({ bytes, limit, name, over }) {
    const kB = (value) => `${(value / 1000).toFixed(1)} kB`;
    return `${over ? '✗' : '✓'} ${name}: ${kB(bytes)} of ${kB(limit)}`;
}
