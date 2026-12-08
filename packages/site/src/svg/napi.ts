// @oxvg/napi’s API over @oxvg/wasm, for vite-plugin-svg-react’s source in the
// browser. The two bindings run the same optimiser, but spell some of a
// config’s values differently, so configs are translated both ways: into
// the WASM spelling for `optimise` and `extend`, and back for what `extend`
// returns, which the plugin spreads its own prefixIds into.
//
// The differences in OXVG 0.0.10, napi first:
// - presets: 'None', 'Default', 'Safe' vs 'none', 'default', 'safe'
// - convertColors.method: 'Lightning', 'CurrentColor' vs 'lightning',
//   'currentColor'
// - minifyStyles.usage: 'False', 'True', 'Force' vs false, true, 'force'
// - prefixIds.prefix: { type: 'Default' }, { type: 'None' } and
//   { type: 'Prefix', prefix } vs true, false and the prefix itself
// - sortAttrs.xmlnsOrder: 'Alphabetical', 'Front' vs 'alphabetical', 'front'
// - removeEditorsNSData.additionalNamespaces, as extend returns it: a Set
//   vs an array (either binding takes either)
// - errors: napi throws an Error, the WASM build its message as a string
//
// Only napi’s spellings are translated. Anything else passes through as is:
// a value neither binding knows fails in both, with each binding’s own
// message, and one already in the WASM spelling works here, where napi
// would reject it.
//
// One difference isn’t a spelling, so it stays: napi refuses any document
// with a DTD (“XML with DTD detected”), and the WASM build optimizes it. The
// plugin blanks an SVG’s prolog before OXVG sees it, so it never passes one.
//
// The parity test (napi.test.ts) runs the same configs through both
// bindings, so a release that changes a spelling fails there.
import type * as OXVGWasm from '@oxvg/wasm';

export type Extends = 'Default' | 'None' | 'Safe';
type Jobs = Record<string, unknown>;

/** the slice of @oxvg/napi vite-plugin-svg-react calls */
export type NapiStandIn = {
    extend: (preset: Extends, config?: null | object) => Jobs;
    optimise: (svg: string, config?: null | object) => string;
};

type WasmBinding = Pick<typeof OXVGWasm, 'extend' | 'optimise'>;

const PRESETS: Record<string, OXVGWasm.Extends> = {
    Default: 'default',
    None: 'none',
    Safe: 'safe',
};
const METHODS: Record<string, unknown> = {
    CurrentColor: 'currentColor',
    Lightning: 'lightning',
};
const USAGES: Record<string, unknown> = { False: false, Force: 'force', True: true };
const XMLNS_ORDERS: Record<string, unknown> = {
    Alphabetical: 'alphabetical',
    Front: 'front',
};

// each table the other way round
const invert = (table: Record<string, unknown>) =>
    new Map(Object.entries(table).map(([napi, wasm]) => [wasm, napi]));
const WASM_METHODS = invert(METHODS);
const WASM_USAGES = invert(USAGES);
const WASM_XMLNS_ORDERS = invert(XMLNS_ORDERS);

const isRecord = (value: unknown): value is Jobs =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

const lookUp = (table: Record<string, unknown>, value: unknown) =>
    typeof value === 'string' && Object.hasOwn(table, value) ? table[value] : value;

export function toNapiJobs(jobs: Jobs): Jobs {
    const fromWasm = (table: Map<unknown, string>) => (value: unknown) =>
        table.get(value) ?? value;
    let config = withField(jobs, 'convertColors', 'method', fromWasm(WASM_METHODS));
    config = withField(config, 'minifyStyles', 'usage', fromWasm(WASM_USAGES));
    config = withField(config, 'prefixIds', 'prefix', toNapiPrefix);
    config = withField(config, 'sortAttrs', 'xmlnsOrder', fromWasm(WASM_XMLNS_ORDERS));
    config = withField(config, 'removeEditorsNSData', 'additionalNamespaces', (value) =>
        Array.isArray(value) ? new Set(value) : value,
    );
    return config;
}

export function toWasmJobs(config: null | object | undefined): Jobs | null | undefined {
    if (!isRecord(config)) return config as null | undefined;
    let jobs = withField(config, 'convertColors', 'method', (value) =>
        lookUp(METHODS, value),
    );
    jobs = withField(jobs, 'minifyStyles', 'usage', (value) => lookUp(USAGES, value));
    jobs = withField(jobs, 'prefixIds', 'prefix', toWasmPrefix);
    jobs = withField(jobs, 'sortAttrs', 'xmlnsOrder', (value) =>
        lookUp(XMLNS_ORDERS, value),
    );
    return jobs;
}

function toNapiPrefix(prefix: unknown): unknown {
    if (prefix === true || prefix == null) return { type: 'Default' };
    if (prefix === false) return { type: 'None' };
    if (typeof prefix === 'string') return { prefix, type: 'Prefix' };
    return prefix;
}

function toWasmPrefix(prefix: unknown): unknown {
    if (!isRecord(prefix)) return prefix;
    if (prefix.type === 'Default') return true;
    if (prefix.type === 'None') return false;
    if (prefix.type === 'Prefix' && typeof prefix.prefix === 'string') {
        return prefix.prefix;
    }
    return prefix;
}

// a job’s parameters with one field replaced, if the job has that field
function withField(
    jobs: Jobs,
    job: string,
    field: string,
    translate: (value: unknown) => unknown,
): Jobs {
    const params = jobs[job];
    if (!isRecord(params) || !(field in params)) return jobs;
    return { ...jobs, [job]: { ...params, [field]: translate(params[field]) } };
}

// napi throws an Error; the WASM build throws the message alone
function rethrow(error: unknown): never {
    throw error instanceof Error ? error : new Error(String(error));
}

/** @oxvg/napi’s extend and optimise, run by a WASM build of OXVG */
export function createNapiStandIn(wasm: WasmBinding): NapiStandIn {
    return {
        extend(preset, config) {
            try {
                return toNapiJobs(
                    wasm.extend(
                        (PRESETS[preset] ?? preset) as OXVGWasm.Extends,
                        toWasmJobs(config) as OXVGWasm.Jobs | null | undefined,
                    ) as Jobs,
                );
            } catch (error) {
                return rethrow(error);
            }
        },
        optimise(svg, config) {
            try {
                return wasm.optimise(
                    svg,
                    toWasmJobs(config) as OXVGWasm.Jobs | null | undefined,
                );
            } catch (error) {
                return rethrow(error);
            }
        },
    };
}
