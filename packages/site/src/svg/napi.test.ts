// The stand-in’s translation against napi itself, for every value whose
// spelling differs between the bindings. The playground only ever sends
// `optimize: true`’s config, which optimizer.test.ts covers end to end;
// this covers the rest of what the stand-in claims to be: @oxvg/napi.
import { createRequire } from 'node:module';

import * as napi from '@oxvg/napi';
import * as wasm from '@oxvg/wasm/server';
import { describe, expect, it } from 'vitest';

import { CORPUS } from './corpus.js';
import { createNAPIStandIn, type Extends, OXVGRejection } from './napi.js';

const standIn = createNAPIStandIn(wasm);

const require = createRequire(import.meta.url);

// the WASM build’s glue run again, for an instance of its own: Node caches
// a module, and the glue instantiates the wasm as it runs
function loadFreshWASM(): typeof wasm {
    const glue = require.resolve('@oxvg/wasm/server');
    delete require.cache[glue];
    return require(glue) as typeof wasm;
}

// napi refuses a DTD and the WASM build doesn’t (see napi.ts), so these
// compare on SVGs without one, and the difference has its own test
const hasDTD = (svg: string) => svg.includes('<!DOCTYPE');
const NO_DTD_CORPUS = CORPUS.filter(({ svg }) => !hasDTD(svg));

const PRESETS: Array<Extends> = ['Default', 'None', 'Safe'];

// Each value of each job parameter the bindings spell differently. To find
// them, run every job parameter that isn’t a plain boolean, number or
// string in either binding’s .d.ts through both bindings: repeat that with
// each OXVG bump, since a difference this list misses goes untested.
const VARIANTS: Array<object> = [
    { convertColors: { method: 'CurrentColor' } },
    { convertColors: { method: 'Lightning' } },
    ...['False', 'True', 'Force'].map((usage) => ({ minifyStyles: { usage } })),
    ...[{ type: 'Default' }, { type: 'None' }, { prefix: 'p', type: 'Prefix' }].map(
        (prefix) => ({
            prefixIds: { delim: '_', prefix, prefixClassNames: true, prefixIds: true },
        }),
    ),
    ...['Alphabetical', 'Front'].map((xmlnsOrder) => ({
        sortAttrs: { order: ['id', 'xmlns'], xmlnsOrder },
    })),
    { removeComments: { preservePatterns: [{ regex: 'keep' }] } },
    { removeEditorsNSData: { additionalNamespaces: new Set(['http://example.com/ns']) } },
];

const outcome = (run: () => unknown) => {
    try {
        return { result: run() };
    } catch (error) {
        return { error: error instanceof Error ? error.message : error };
    }
};

describe('the @oxvg/napi stand-in', () => {
    it('extends each preset as napi does, with and without a config', () => {
        for (const preset of PRESETS) {
            for (const config of [undefined, null, ...VARIANTS]) {
                expect({
                    config,
                    preset,
                    ...outcome(() => standIn.extend(preset, config)),
                }).toEqual({
                    config,
                    preset,
                    ...outcome(() => napi.extend(preset, config as napi.Jobs)),
                });
            }
        }
    });

    it('optimises with each spelling as napi does', () => {
        const configs = [
            undefined,
            null,
            ...PRESETS.map((preset) => napi.extend(preset)),
            ...VARIANTS,
            // each variant inside the preset, as a customized one would be
            ...VARIANTS.map((variant) => ({ ...napi.extend('Default'), ...variant })),
        ];
        for (const { name, svg } of NO_DTD_CORPUS) {
            for (const config of configs) {
                expect({
                    config,
                    name,
                    ...outcome(() => standIn.optimise(svg, config)),
                }).toEqual({
                    config,
                    name,
                    ...outcome(() => napi.optimise(svg, config as napi.Jobs)),
                });
            }
        }
    });

    it('optimises a DTD that napi refuses', () => {
        // when this fails, OXVG’s bindings agree on DTDs: drop the
        // difference from napi.ts and compare the whole corpus above
        const svg = CORPUS.find((entry) => hasDTD(entry.svg))!.svg;
        expect(() => napi.optimise(svg)).toThrow('XML with DTD detected');
        expect(standIn.optimise(svg)).toMatch(/^<svg /);
    });

    it('fails on a value in neither spelling, as napi does', () => {
        // the messages are each deserializer’s own, so only the outcome
        // can match
        const prefixIds = (prefix: unknown) => ({
            prefixIds: { delim: '_', prefix, prefixClassNames: false, prefixIds: true },
        });
        const malformed = [
            prefixIds({ type: 'Prefix' }),
            prefixIds({ prefix: 1, type: 'Prefix' }),
            prefixIds({ type: 'Bogus' }),
            prefixIds({}),
            { convertColors: { method: 'Bogus' } },
            { minifyStyles: { usage: 'Bogus' } },
            { sortAttrs: { xmlnsOrder: 'Bogus' } },
        ];
        const svg = '<svg xmlns="http://www.w3.org/2000/svg"><g id="a"/></svg>';
        for (const config of malformed) {
            expect(() => napi.optimise(svg, config as napi.Jobs)).toThrow(Error);
            expect(() => standIn.optimise(svg, config)).toThrow(Error);
        }
    });

    it('takes a job missing a parameter that napi requires', () => {
        // when this fails, the bindings agree on required parameters: drop
        // the difference from napi.ts
        const config = { precheck: { failFast: true } };
        const svg = '<svg xmlns="http://www.w3.org/2000/svg"/>';
        expect(() => napi.optimise(svg, config as napi.Jobs)).toThrow(
            'Missing field `precleanChecks`',
        );
        expect(standIn.optimise(svg, config)).toBe(svg);
    });

    it('reads a pattern as a JavaScript RegExp, where napi reads a Rust regex', () => {
        // when this fails, the bindings agree on pattern syntax: drop the
        // difference from napi.ts
        const svg = '<svg xmlns="http://www.w3.org/2000/svg"><!-- keep --></svg>';
        const config = { removeComments: { preservePatterns: [{ regex: 'k(?=eep)' }] } };
        expect(() => napi.optimise(svg, config as napi.Jobs)).toThrow('look-around');
        expect(standIn.optimise(svg, config)).toBe(svg);
    });

    it('throws OXVG’s rejections as OXVGRejection, and anything else as it is', () => {
        // a pattern the WASM build can’t compile breaks its instance, so
        // this runs on an instance of its own
        const isolated = createNAPIStandIn(loadFreshWASM());
        const svg = '<svg xmlns="http://www.w3.org/2000/svg"><!-- keep --></svg>';
        // a document it can’t parse, and a config it can’t read
        expect(() => isolated.optimise('<svg')).toThrow(OXVGRejection);
        expect(() =>
            isolated.optimise(svg, { minifyStyles: { usage: 'Bogus' } }),
        ).toThrow(OXVGRejection);
        const pattern = { removeComments: { preservePatterns: [{ regex: '(?i)keep' }] } };
        expect(() => isolated.optimise(svg, pattern)).toThrow(SyntaxError);
        // and the instance is broken after it
        expect(() => isolated.optimise(svg)).toThrow(WebAssembly.RuntimeError);
    });

    it('throws an Error, as napi does', () => {
        expect(() => napi.optimise('<svg', {})).toThrow(Error);
        expect(() => standIn.optimise('<svg', {})).toThrow(Error);
    });
});
