// @oxvg/napi’s API over @oxvg/wasm, for vite-plugin-svg-react’s source in the
// browser. The two bindings run the same optimiser, but spell some of a
// config’s values differently, so configs are translated both ways: into
// the WASM spelling for `optimise` and `extend`, and back for what `extend`
// returns, which the plugin spreads its own prefixIds into.
//
// 1. Spellings in OXVG 0.0.10, napi first, which this translates:
//    - presets: 'None', 'Default', 'Safe' vs 'none', 'default', 'safe'
//    - convertColors.method: 'Lightning', 'CurrentColor' vs 'lightning',
//      'currentColor'
//    - minifyStyles.usage: 'False', 'True', 'Force' vs false, true, 'force'
//    - prefixIds.prefix: { type: 'Default' }, { type: 'None' } and
//      { type: 'Prefix', prefix } vs true, false and the prefix itself
//    - removeComments.preservePatterns: [{ regex }] vs the regexes alone
//    - sortAttrs.xmlnsOrder: 'Alphabetical', 'Front' vs 'alphabetical',
//      'front'
//    - removeEditorsNSData.additionalNamespaces, as extend returns it: a
//      Set vs an array (either binding takes either)
//    - errors: napi throws an Error, the WASM build its message as a string
//      (or, for a config it can’t read, a plain Error). The stand-in throws
//      these as an OXVGRejection, which lets the optimizer’s worker tell
//      OXVG rejecting its input from anything else.
// 2. Values outside napi’s spellings pass through as is. A value neither
//    binding knows fails in both, with each binding’s own message, and one
//    already in the WASM spelling works here, where napi would reject it.
// 3. Differences that aren’t spellings, which stay:
//    - napi refuses any document with a DTD, and the WASM build optimizes
//      it. The plugin blanks an SVG’s prolog first, so it never passes one.
//    - napi refuses a job missing a parameter its types don’t mark
//      optional, where the WASM build fills in the default.
//    - Patterns (removeComments.preservePatterns, removeAttrs.attrs) are
//      Rust regexes in napi and JavaScript RegExps in the WASM build, so
//      one can match differently or compile on one side only. A pattern
//      the WASM build can’t compile throws a SyntaxError from inside the
//      wasm, and leaves a RefCell borrowed, so every call after it panics.
//    - The WASM build traps where napi doesn’t: on about 450 levels of
//      nesting, which breaks the instance for every call after it, and
//      after a closepath followed by numbers (`Z 2 2`), where it grows its
//      memory past 2 GB first (and napi aborts the process).
//    - So an instance that threw anything but a rejection can’t be trusted
//      again, and the optimizer’s worker reports it and is replaced
//      (optimizer.ts).
//
// The parity tests (napi.test.ts, optimizer.test.ts) run the same configs
// and SVGs through both bindings, so a release that changes any of this
// but the closepath trap, which no test can run, fails there.
import type * as OXVGWASM from '@oxvg/wasm';

export type Extends = 'Default' | 'None' | 'Safe';
type Jobs = Record<string, unknown>;

/** the slice of @oxvg/napi vite-plugin-svg-react calls */
export type NAPIStandIn = {
    extend: (preset: Extends, config?: null | object) => Jobs;
    optimise: (svg: string, config?: null | object) => string;
};

type WASMBinding = Pick<typeof OXVGWASM, 'extend' | 'optimise'>;

const PRESETS: Record<string, unknown> = {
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

// own keys only, so a value such as 'constructor' doesn’t read the prototype
const lookUp = (table: Record<string, unknown>, value: unknown) =>
    typeof value === 'string' && Object.hasOwn(table, value) ? table[value] : value;

// each of an array’s items translated, if the value is an array
const eachItem = (translate: (item: unknown) => unknown) => (value: unknown) =>
    Array.isArray(value) ? value.map(translate) : value;

export function toNAPIJobs(jobs: Jobs): Jobs {
    const fromWASM = (table: Map<unknown, string>) => (value: unknown) =>
        table.get(value) ?? value;
    let config = withField(jobs, 'convertColors', 'method', fromWASM(WASM_METHODS));
    config = withField(config, 'minifyStyles', 'usage', fromWASM(WASM_USAGES));
    config = withField(config, 'prefixIds', 'prefix', toNAPIPrefix);
    config = withField(
        config,
        'removeComments',
        'preservePatterns',
        eachItem((regex) => (typeof regex === 'string' ? { regex } : regex)),
    );
    config = withField(config, 'sortAttrs', 'xmlnsOrder', fromWASM(WASM_XMLNS_ORDERS));
    config = withField(config, 'removeEditorsNSData', 'additionalNamespaces', (value) =>
        Array.isArray(value) ? new Set(value) : value,
    );
    return config;
}

export function toWASMJobs(config: null | object | undefined): Jobs | null | undefined {
    if (!isRecord(config)) return config as null | undefined;
    let jobs = withField(config, 'convertColors', 'method', (value) =>
        lookUp(METHODS, value),
    );
    jobs = withField(jobs, 'minifyStyles', 'usage', (value) => lookUp(USAGES, value));
    jobs = withField(jobs, 'prefixIds', 'prefix', toWASMPrefix);
    jobs = withField(
        jobs,
        'removeComments',
        'preservePatterns',
        eachItem((pattern) =>
            isRecord(pattern) && typeof pattern.regex === 'string'
                ? pattern.regex
                : pattern,
        ),
    );
    jobs = withField(jobs, 'sortAttrs', 'xmlnsOrder', (value) =>
        lookUp(XMLNS_ORDERS, value),
    );
    return jobs;
}

function toNAPIPrefix(prefix: unknown): unknown {
    if (prefix === true || prefix == null) return { type: 'Default' };
    if (prefix === false) return { type: 'None' };
    if (typeof prefix === 'string') return { prefix, type: 'Prefix' };
    return prefix;
}

function toWASMPrefix(prefix: unknown): unknown {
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

/** OXVG rejecting what it was given, the one way it fails cleanly */
export class OXVGRejection extends Error {
    override name = 'OXVGRejection';
}

// OXVG’s own rejections come back as a string, or as a plain Error for a
// config it can’t read; anything else (a SyntaxError, a RangeError, a
// trap’s RuntimeError) unwound through the wasm, and stays as it is
function rethrow(error: unknown): never {
    if (typeof error === 'string') throw new OXVGRejection(error);
    if (error instanceof Error && error.constructor === Error) {
        throw new OXVGRejection(error.message, { cause: error });
    }
    throw error;
}

/** @oxvg/napi’s extend and optimise, run by a WASM build of OXVG */
export function createNAPIStandIn(wasm: WASMBinding): NAPIStandIn {
    return {
        extend(preset, config) {
            try {
                return toNAPIJobs(
                    wasm.extend(
                        lookUp(PRESETS, preset) as OXVGWASM.Extends,
                        toWASMJobs(config) as OXVGWASM.Jobs | null | undefined,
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
                    toWASMJobs(config) as OXVGWASM.Jobs | null | undefined,
                );
            } catch (error) {
                return rethrow(error);
            }
        },
    };
}
