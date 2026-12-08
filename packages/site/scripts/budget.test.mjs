import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { getPageScripts, measureBudget } from './budget.mjs';

// a build where shared chunks import the entry back, as Rolldown’s do (for
// React), and a lazy module imports another lazy module dynamically
const manifest = {
    _runtime: { file: 'assets/runtime.js' },
    _shared: { file: 'assets/shared.js', imports: ['src/entry.tsx', '_runtime'] },
    'src/Demo.tsx': {
        dynamicImports: ['src/Editor.tsx'],
        file: 'assets/Demo.js',
        imports: ['src/entry.tsx', '_shared', '_runtime'],
        isDynamicEntry: true,
    },
    'src/Editor.tsx': {
        file: 'assets/Editor.js',
        imports: ['src/entry.tsx', '_shared'],
        isDynamicEntry: true,
    },
    'src/entry.tsx': { file: 'assets/entry.js', imports: ['_runtime'], isEntry: true },
};

describe('getPageScripts', () => {
    it('finds module scripts and module preloads, in either attribute order', () => {
        const html = `<!DOCTYPE html><html><head>
<link rel="modulepreload" href="/assets/a.js"/>
<link href="/assets/b.js" rel="modulepreload">
<link rel="preload" href="/font.woff2" as="font"/>
<link rel="stylesheet" href="/style.css"/>
<script>window.inline = true;</script>
<script src="/classic.js"></script>
</head><body><script type="module" src="/assets/entry.js" async=""></script>
<script src="/assets/a.js" type="module"></script></body></html>`;
        expect(getPageScripts(html)).toEqual([
            '/assets/a.js',
            '/assets/b.js',
            '/assets/entry.js',
        ]);
    });

    it('finds none in a page without scripts', () => {
        expect(getPageScripts('<!DOCTYPE html><html><body></body></html>')).toEqual([]);
    });
});

describe('measureBudget', () => {
    let directory;
    const sizes = {};

    beforeEach(async () => {
        directory = await mkdtemp(join(tmpdir(), 'budget-'));
        await mkdir(join(directory, 'assets'));
        // text that gzip can’t shrink much, so sizes are easy to reason about
        const files = {
            'Demo.js': 3000,
            'Editor.js': 5000,
            'entry.js': 4000,
            'runtime.js': 100,
            'shared.js': 2000,
            'worker-abc.js': 1500,
        };
        for (const [name, length] of Object.entries(files)) {
            let text = '';
            for (let index = 0; text.length < length; index += 1) {
                text += Math.sin(index).toString(36);
            }
            await writeFile(join(directory, 'assets', name), text);
            sizes[name] = gzipSync(text).length;
        }
    });

    afterEach(async () => {
        await rm(directory, { force: true, recursive: true });
    });

    const pages = [
        {
            html: '<script type="module" src="/assets/entry.js"></script><link rel="modulepreload" href="/assets/runtime.js"><link rel="modulepreload" href="/assets/Demo.js"><link rel="modulepreload" href="/assets/shared.js">',
            path: '/demo/',
        },
        {
            html: '<script type="module" src="/assets/entry.js"></script><link rel="modulepreload" href="/assets/runtime.js">',
            path: '/',
        },
    ];

    const measure = (budget) =>
        measureBudget({
            budget,
            clientDirectory: directory,
            entryKey: 'src/entry.tsx',
            manifest,
            pages,
        });

    it('measures the entry, each page and each lazy item against its limit', async () => {
        const entry = sizes['entry.js'] + sizes['runtime.js'];
        const demoPage = entry + sizes['Demo.js'] + sizes['shared.js'];
        const results = await measure({
            entry: entry / 1000,
            lazy: [
                // beyond the entry: the editor and the chunk it shares
                {
                    kB: (sizes['Editor.js'] + sizes['shared.js'] - 1) / 1000,
                    module: 'src/Editor.tsx',
                    name: 'editor',
                },
                { files: /^assets\/worker-\w+\.js$/, kB: 10, name: 'worker' },
            ],
            page: (demoPage - 1) / 1000,
        });
        expect(results).toEqual([
            { bytes: entry, limit: entry, name: 'entry', over: false },
            { bytes: demoPage, limit: demoPage - 1, name: 'page /demo/', over: true },
            { bytes: entry, limit: demoPage - 1, name: 'page /', over: false },
            {
                bytes: sizes['Editor.js'] + sizes['shared.js'],
                limit: sizes['Editor.js'] + sizes['shared.js'] - 1,
                name: 'lazy editor',
                over: true,
            },
            {
                bytes: sizes['worker-abc.js'],
                limit: 10_000,
                name: 'lazy worker',
                over: false,
            },
        ]);
    });

    // the editor loads on demand and no page preloads it, and the worker is
    // outside the manifest: each needs a line of its own
    it('throws for a script no measure counts, by its module where it has one', async () => {
        await expect(measure({ entry: 100, lazy: [], page: 100 })).rejects.toThrow(
            /need a line in BUDGET\.lazy .*: src\/Editor\.tsx, assets\/worker-abc\.js$/,
        );
    });

    it('counts a script once any measure does', async () => {
        await expect(
            measure({
                entry: 100,
                lazy: [
                    { kB: 100, module: 'src/Editor.tsx', name: 'editor' },
                    { files: /^assets\/worker-\w+\.js$/, kB: 100, name: 'worker' },
                ],
                page: 100,
            }),
        ).resolves.toHaveLength(5);
    });

    // a module the entry already loads would otherwise measure 0 kB and pass
    it('throws for a module line that loads nothing beyond the entry', async () => {
        await expect(
            measure({
                entry: 100,
                lazy: [{ kB: 10, module: 'src/entry.tsx', name: 'entry again' }],
                page: 100,
            }),
        ).rejects.toThrow('src/entry.tsx loads nothing beyond the entry');
    });

    // a renamed worker would otherwise drop out of the budget unnoticed
    it('throws when no emitted file matches a lazy item’s pattern', async () => {
        await expect(
            measure({
                entry: 100,
                lazy: [{ files: /^assets\/gone-\w+\.js$/, kB: 10, name: 'gone' }],
                page: 100,
            }),
        ).rejects.toThrow(
            'No file the build emitted matches /^assets\\/gone-\\w+\\.js$/',
        );
    });
});
