// The plugin’s paths on Windows, with `node:path` as it is there. Vite hands
// plugins ids with forward slashes, while `node:path` returns backslashes.
import type * as NodePath from 'node:path';
import type * as Vite from 'vite';

import { describe, expect, it, vi } from 'vitest';

import styleSheets from './vite.js';

vi.mock('node:path', async () => {
    const path = await vi.importActual<typeof NodePath>('node:path');
    return { ...path.win32, default: path.win32 };
});

// Vite’s normalizePath turns backslashes into slashes only on Windows
vi.mock('vite', async () => {
    const vite = await vi.importActual<typeof Vite>('vite');
    const path = await vi.importActual<typeof NodePath>('node:path');
    return {
        ...vite,
        normalizePath: (id: string) => path.posix.normalize(id.replaceAll('\\', '/')),
    };
});

type Hook<Handler> = { handler: Handler };

const ROOT = 'C:/project';
const FILE = 'C:/project/node_modules/@scope/ui/dist/raw/src/card.css';

describe.each(['build', 'dev'] as const)('in %s', (mode) => {
    it('keeps the href a raw library build’s import carries', async () => {
        const plugin = styleSheets({ prefix: '@app/' });
        const resolveId = plugin.resolveId as Hook<
            (this: unknown, source: string, importer: string) => Promise<string>
        >;
        const load = plugin.load as Hook<(this: unknown, id: string) => string>;

        const id = await resolveId.handler.call(
            {
                environment: { config: { root: ROOT }, mode },
                resolve: () => Promise.resolve({ id: FILE }),
            },
            './src/card.css?sheet=%40scope%2Fui%2Fsrc%2Fcard.css',
            'C:/project/node_modules/@scope/ui/dist/raw/index.js',
        );
        const code = load.handler.call(
            { environment: { config: { consumer: 'client', root: ROOT }, mode } },
            id,
        );

        expect(code).toContain('href: "@scope/ui/src/card.css"');
        expect(code).toContain(`"${FILE}?inline"`);
    });
});

it('gives a raw library build’s sheet an id with forward slashes', async () => {
    const plugin = styleSheets({ library: 'raw', prefix: '@scope/ui/' });
    const buildStart = plugin.buildStart as (
        this: unknown,
        options: unknown,
    ) => Promise<void>;
    const resolveId = plugin.resolveId as Hook<
        (this: unknown, source: string, importer: string) => Promise<{ id: string }>
    >;
    const context = {
        emitFile: () => null,
        environment: { config: { root: ROOT }, mode: 'build' },
        load: () => Promise.resolve({ code: 'export default ".card{}"' }),
        meta: { rolldownVersion: '1.2.19' },
        // the sheet, its `?inline` import and the entry, each already absolute
        resolve: (source: string) =>
            Promise.resolve({
                external: false,
                id:
                    source === './card.css'
                        ? 'C:/project/src/components/card.css'
                        : source,
            }),
    };

    await buildStart.call(context, { input: ['C:/project/src/index.ts'] });
    const resolved = await resolveId.handler.call(
        context,
        './card.css?sheet',
        'C:/project/src/components/Card.tsx',
    );

    // the entries’ directory, then the sheet’s path from the Vite root
    expect(resolved.id).toBe(
        'C:/project/src/src/components/card.css?sheet=%40scope%2Fui%2Fsrc%2Fcomponents%2Fcard.css',
    );
});
