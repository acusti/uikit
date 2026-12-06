// The Compiled tab only shows what the plugin emits if the WASM bindings it
// runs are the version the plugin pins, and if they load: S1 (#601) found
// that a mismatched @emnapi/core breaks them at init. This runs them through
// the same /workerd entry the worker uses and compares their output with the
// native bindings the plugin and the build use.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { createInstance } from '@oxc-transform-react/binding-wasm32-wasip1/workerd';
import reactCompiler from '@acusti/vite-plugin-react-compiler';
import { transform } from 'oxc-transform-react';
import { describe, expect, it } from 'vitest';

import { compilerOptions } from '../../../../vite.config.base.js';
import { TRANSFORM_OPTIONS } from './compiler.js';
import { getShippedSources } from './sources.js';

const require = createRequire(import.meta.url);

function readManifest(path: string) {
    return JSON.parse(readFileSync(path, 'utf8')) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
        version: string;
    };
}

const site = readManifest(fileURLToPath(new URL('../../package.json', import.meta.url)));
const plugin = readManifest(
    fileURLToPath(
        new URL('../../../vite-plugin-react-compiler/package.json', import.meta.url),
    ),
);

describe('the Compiled tab’s compiler', () => {
    it('runs the oxc-transform-react version the plugin pins', () => {
        const pinned = plugin.dependencies!['oxc-transform-react'];
        expect(pinned).toMatch(/^\d+\.\d+\.\d+$/);
        expect(site.dependencies!['@oxc-transform-react/binding-wasm32-wasip1']).toBe(
            pinned,
        );
        expect(site.devDependencies!['oxc-transform-react']).toBe(pinned);
        expect(
            readManifest(
                require.resolve('@oxc-transform-react/binding-wasm32-wasip1/package.json'),
            ).version,
        ).toBe(pinned);
        expect(
            readManifest(require.resolve('oxc-transform-react/package.json')).version,
        ).toBe(pinned);
    });

    it('emits what the site’s plugin emits, from WASM', async () => {
        // the plugin as vite.config.js sets it up, called as Vite would
        const sitePlugin = reactCompiler({ compiler: compilerOptions });
        const hook = sitePlugin.transform as (
            this: unknown,
            code: string,
            id: string,
        ) => Promise<{ code: string } | null>;
        const context = {
            error(message: string) {
                throw new Error(message);
            },
            warn() {
                return undefined;
            },
        };
        const wasm = readFileSync(
            require.resolve('@oxc-transform-react/binding-wasm32-wasip1/wasm'),
        );
        const instance = await createInstance(WebAssembly.compile(wasm));
        try {
            for (const source of getShippedSources()) {
                const emitted = await hook.call(context, source, '/site/Example.tsx');
                expect(
                    instance.exports.transformSync(
                        'Example.tsx',
                        source,
                        TRANSFORM_OPTIONS,
                    ).code,
                ).toBe(emitted!.code);
            }
        } finally {
            await instance.dispose();
        }
    });

    it('emits what the native bindings emit, from WASM', async () => {
        const wasm = readFileSync(
            require.resolve('@oxc-transform-react/binding-wasm32-wasip1/wasm'),
        );
        const instance = await createInstance(WebAssembly.compile(wasm));
        try {
            const sources = [
                ...getShippedSources(),
                // a skipped component, which only diagnostics explain
                "import { useState } from 'react';\nexport default function Example({ flag }) {\n    if (flag) useState(0);\n    return null;\n}\n",
            ];
            for (const source of sources) {
                const wasmResult = instance.exports.transformSync(
                    'Example.tsx',
                    source,
                    TRANSFORM_OPTIONS,
                );
                const native = await transform('Example.tsx', source, TRANSFORM_OPTIONS);
                expect(wasmResult.code).toBe(native.code);
                expect(wasmResult.errors).toEqual(native.errors);
                expect(wasmResult.fatal).toBe(native.fatal);
            }
            expect(
                instance.exports.transformSync(
                    'Example.tsx',
                    sources.at(-1)!,
                    TRANSFORM_OPTIONS,
                ).errors[0].message,
            ).toMatch(/Hooks must always be called in a consistent order/);
        } finally {
            await instance.dispose();
        }
    });
});
