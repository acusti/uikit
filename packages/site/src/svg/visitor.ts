// The SVG playground’s pipeline for a visitor’s own SVG, which the build
// can’t have made ahead of time: vite-plugin-svg-react’s own generate.ts
// (scripts/svg-react-browser.mjs), OXVG in a worker when optimize is on,
// Lezer to highlight, and the live editor’s transform, also in the worker
// (optimizer.ts), to turn the module into a component. The demo loads this
// chunk on intent, so a visitor who only browses the examples never does.
import {
    generateComponentModule,
    getComponentName,
} from '../../../vite-plugin-svg-react/src/generate.js';
import type { Segment } from '../Highlighted.js';
import type { ComponentType } from 'react';
import { Fragment, jsx, jsxs } from 'react/jsx-runtime';

import type { Evaluation } from '../live/evaluate.js';
import { highlight } from '../live/highlight.js';
import { highlightXML } from './highlight.js';
import { compile, optimize, type OptimizeResult } from './optimizer.js';
import { type CurrentColorUsage, getRenderedHeight, getSVGTraits } from './traits.js';
import type { Variant } from './variants.js';

export { prefetchOptimizer } from './optimizer.js';

/** a visitor’s SVG, named as a paste (pasted.svg) or by its uploaded file */
export type VisitorSVG = { name: string; svg: string };

/** markup in a pane: its bytes, highlighted */
type Markup = { bytes: number; highlighted: ReadonlyArray<Segment> };

/** why the plugin couldn’t make a module, with where in the SVG when known */
export type BuildFailure = {
    column?: number;
    line?: number;
    message: string;
    /**
     * what failed: reading the SVG, OXVG rejecting it, crashing on it or not
     * loading, compiling the module, or the worker not starting
     */
    stage: 'compile' | 'crashed' | 'failedToStart' | 'optimize' | 'parse' | 'unavailable';
};

export type VisitorBuild = {
    componentName: string;
    name: string;
    original: Markup & { markup: string };
    /** null with optimize off */
    optimized: Markup | null;
} & (
    | { failure: BuildFailure }
    | {
          acceptsFill: boolean;
          acceptsStroke: boolean;
          currentColor: CurrentColorUsage;
          /** the module’s code, highlighted, and the component it evaluates to */
          evaluation: Evaluation;
          /** whether turning dimensions over would change the module */
          hasDimensions: boolean;
          hasRootFill: boolean;
          hasViewBox: boolean;
          highlighted: ReadonlyArray<Segment>;
          renderedHeight: null | string;
      }
);

// what the module’s require() gets: the only import a generated component
// has at runtime, marked as an ES module for sucrase’s interop
const JSX_RUNTIME = Object.freeze({ __esModule: true, Fragment, jsx, jsxs });

const encoder = new TextEncoder();
const toMarkup = (text: string): Markup => ({
    bytes: encoder.encode(text).length,
    highlighted: highlightXML(text),
});

// the parser’s position, which it appends to its message as (line:column)
const POSITION = /\s*\((\d+):(\d+)\)$/;

function toOptimizeFailure(result: Exclude<OptimizeResult, { optimized: string }>) {
    if ('error' in result) return { message: result.error, stage: 'optimize' } as const;
    if ('crashed' in result)
        return { message: result.crashed, stage: 'crashed' } as const;
    if ('unavailable' in result) {
        return { message: result.unavailable, stage: 'unavailable' } as const;
    }
    return { message: result.failedToStart, stage: 'failedToStart' } as const;
}

function toParseFailure(error: unknown, name: string): BuildFailure {
    const raw = error instanceof Error ? error.message : String(error);
    // the pane is headed as an invalid SVG, and names the file
    const prefix = `Invalid SVG in ${name}: `;
    const message = raw.startsWith(prefix) ? raw.slice(prefix.length) : raw;
    const position = POSITION.exec(message);
    return position == null
        ? { message, stage: 'parse' }
        : {
              column: Number(position[2]),
              line: Number(position[1]),
              message: message.slice(0, position.index),
              stage: 'parse',
          };
}

/** what the plugin makes of a visitor’s SVG with one variant of its options */
export async function buildVisitorSVG(
    { name, svg }: VisitorSVG,
    variant: Variant,
): Promise<VisitorBuild> {
    const componentName = getComponentName(name);
    const base = {
        componentName,
        name,
        original: { ...toMarkup(svg), markup: svg },
    };
    const generate = (source: string, dimensions: boolean) =>
        generateComponentModule(source, name, { dimensions, icon: variant.icon });

    // The plugin optimizes first and reads OXVG’s output, so a malformed SVG
    // fails there with OXVG’s message, which isn’t split into a line and
    // column. This reads the SVG first, so that it fails with its line and
    // column, whatever the options.
    let source = svg;
    let code: string;
    try {
        code = generate(svg, variant.dimensions);
    } catch (error) {
        return { ...base, failure: toParseFailure(error, name), optimized: null };
    }

    let optimized: Markup | null = null;
    if (variant.optimize) {
        const result = await optimize(svg, name);
        if (!('optimized' in result)) {
            return { ...base, failure: toOptimizeFailure(result), optimized: null };
        }
        source = result.optimized;
        optimized = toMarkup(source);
        try {
            code = generate(source, variant.dimensions);
        } catch (error) {
            return { ...base, failure: toParseFailure(error, name), optimized };
        }
    }
    const compiled = await compile(code);
    if (!('compiled' in compiled)) {
        const failure: BuildFailure =
            'compileError' in compiled
                ? { message: compiled.compileError, stage: 'compile' }
                : { message: compiled.failedToStart, stage: 'failedToStart' };
        return { ...base, failure, optimized };
    }
    const traits = getSVGTraits(source);
    return {
        ...base,
        acceptsFill: traits.acceptsFill,
        acceptsStroke: traits.acceptsStroke,
        currentColor: traits.currentColor,
        evaluation: runModule(compiled.compiled, `${name}?react`),
        hasDimensions: generate(source, !variant.dimensions) !== code,
        hasRootFill: traits.hasRootFill,
        hasViewBox: traits.hasViewBox,
        highlighted: highlight(code),
        optimized,
        renderedHeight: getRenderedHeight(variant, traits.height),
    };
}

/** runs a compiled component module for its default export */
function runModule(code: string, moduleName: string): Evaluation {
    const exports: Record<string, unknown> = {};
    const require = (specifier: string) => {
        if (specifier === 'react/jsx-runtime') return JSX_RUNTIME;
        throw new Error(
            `${moduleName} imports ${specifier}, which a generated component never does`,
        );
    };
    try {
        // oxlint-disable-next-line typescript/no-implied-eval -- the visitor’s module, run in their page by design
        new Function('require', 'exports', `${code}\n//# sourceURL=${moduleName}`)(
            require,
            exports,
        );
    } catch (error) {
        return { error: { kind: 'runtime', message: String(error) }, ok: false };
    }
    return typeof exports.default === 'function'
        ? { Component: exports.default as ComponentType, ok: true }
        : {
              error: { kind: 'runtime', message: `${moduleName} has no default export` },
              ok: false,
          };
}
