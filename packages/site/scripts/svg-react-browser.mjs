// Runs @acusti/vite-plugin-svg-react’s own source in the browser, unchanged
// (plans/showcase-site.md, Decision 6):
//
// 1. Node imports: the plugin’s node:path, node:crypto and @oxvg/napi become
//    the site’s browser modules in src/svg/, but only for importers in the
//    plugin’s src/, and only in the browser. The same config builds the
//    prerender, where Node’s own are right, so resolve.alias, which can’t
//    be scoped, won’t do.
// 2. OXVG’s node build: @oxvg/wasm’s web build parses with DOMParser, which
//    a worker doesn’t have, and returns "" for input napi rejects. Its node
//    build uses OXVG’s own parser, as napi does, but is CommonJS for Node:
//    - its .wasm isn’t exported, so its path resolves here, for a ?url import
//    - Its glue becomes an ES module here, with a `require` that has only
//      fs: a readFileSync that returns the bytes src/svg/oxvg.ts fetched and
//      handed to virtual:oxvg-wasm-bytes before importing the glue. The
//      glue reads them as it starts, synchronously, so they can’t be
//      awaited there. And it names the file with __dirname, defined for it.
//    - the dev server mustn’t pre-bundle it: that would bundle the glue as
//      CommonJS, without this conversion, and with its own copy of the
//      bytes’ module, which the stand-in never fills
//
// The site imports plugin files the package doesn’t export, so this depends
// on the plugin’s layout and imports: a new Node import there fails the
// site’s tests (src/svg/*.test.ts), and fixing that is the site’s job.
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import { normalizePath } from 'vite';

const require = createRequire(import.meta.url);

const OXVG_WASM = '@oxvg/wasm';
const GLUE = `${OXVG_WASM}/server`;
const WASM_BYTES = 'virtual:oxvg-wasm-bytes';
const WASM_URL = `${OXVG_WASM}/dist/node/oxvg_wasm_bg.wasm?url`;

/**
 * @param {{ root: string }} options the site’s root
 * @returns {import('vite').Plugin}
 */
export default function svgReactBrowser({ root }) {
    // with forward slashes, as Vite’s ids have them on every OS
    const pluginSource = `${normalizePath(join(root, '../vite-plugin-svg-react/src'))}/`;
    const standIns = new Map(
        [
            ['@oxvg/napi', 'src/svg/oxvg.ts'],
            ['node:crypto', 'src/svg/crypto.ts'],
            ['node:path', 'src/svg/path.ts'],
        ].map(([source, path]) => [source, normalizePath(join(root, path))]),
    );
    const glue = require.resolve(GLUE);
    const wasm = join(dirname(glue), 'oxvg_wasm_bg.wasm');
    // a virtual id, without the file’s .cjs, which would make the bundler
    // read the converted glue as CommonJS
    const glueId = `\0${GLUE}`;
    const wasmBytesId = `\0${WASM_BYTES}`;

    return {
        config: () => ({ optimizeDeps: { exclude: [OXVG_WASM] } }),
        enforce: 'pre',
        async load(id) {
            if (id === glueId) return toModule(await readFile(glue, 'utf8'));
            if (id !== wasmBytesId) return null;
            return [
                'let wasmBytes;',
                'export function setWASMBytes(bytes) { wasmBytes = bytes; }',
                'export function readFileSync() {',
                // reached only if the glue is imported some other way than
                // through src/svg/oxvg.ts
                "    if (wasmBytes == null) throw new Error('OXVG’s glue ran before its wasm was fetched');",
                '    return wasmBytes;',
                '}',
            ].join('\n');
        },
        name: 'uikit-site:svg-react-browser',
        resolveId(source, importer) {
            if (source === WASM_BYTES) return wasmBytesId;
            if (source === WASM_URL) return `${wasm}?url`;
            // the server build, the prerender and tests in Node run the
            // plugin on Node, so they keep its own modules
            if (importer == null || this.environment.config.consumer !== 'client') {
                return null;
            }
            if (source === GLUE) return glueId;
            if (importer.startsWith(pluginSource)) return standIns.get(source) ?? null;
            return null;
        },
    };
}

// the glue as an ES module, wrapped as Node wraps CommonJS, with a `require`
// that has only fs
const toModule = (code) =>
    [
        `import * as fs from ${JSON.stringify(WASM_BYTES)};`,
        'const require = (id) => {',
        "    if (id === 'fs') return fs;",
        '    throw new Error(`OXVG’s glue has no ${id} in the browser`);',
        '};',
        'const module = { exports: {} };',
        '(function (exports, require, module, __dirname) {',
        code,
        "})(module.exports, require, module, '');",
        'export const { extend, optimise } = module.exports;',
    ].join('\n');
