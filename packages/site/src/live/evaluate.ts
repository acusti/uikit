// Turns the code in the live editor into a component: sucrase strips the
// types, compiles the JSX and turns imports into require() calls, then the
// module runs with the scope’s require. Sucrase keeps every line where it
// was, and so does the loop guard, so a runtime error’s line in the stack is
// its line in the editor.
import { type ComponentType, isValidElement } from 'react';
import { transform } from 'sucrase';

import {
    createLoopGuard,
    guardLoops,
    LOOP_GUARD_NAME,
    LoopLimitError,
} from './loopGuard.js';
import { ImportError, requireModule } from './scope.js';

export type Evaluation =
    | { Component: ComponentType; ok: true }
    | { error: LiveError; ok: false };

/** an error to show beside the code, at its line (and column) when known */
export type LiveError = {
    column?: number;
    kind: 'runtime' | 'transform';
    line?: number;
    message: string;
};

/**
 * The module’s name in stack traces, so its frames can be told apart. Each
 * editor passes its own, so an error thrown later (from an event handler,
 * say) can be traced to the editor whose code threw it.
 */
export const DEFAULT_MODULE_NAME = 'live-example.tsx';
const PROBE_MODULE_NAME = 'live-probe.tsx';
const PARAMETERS = ['require', 'exports', LOOP_GUARD_NAME] as const;

let lineOffset: number | undefined;

export function evaluate(source: string, moduleName = DEFAULT_MODULE_NAME): Evaluation {
    let code: string;
    try {
        code = guardLoops(transformCode(source));
    } catch (error) {
        // sucrase’s position is just past the token it couldn’t parse, so as a
        // 1-based column it’s that token’s last character
        const loc = (error as { loc?: { column: number; line: number } }).loc;
        return {
            error: {
                column: loc == null || loc.column === 0 ? undefined : loc.column,
                kind: 'transform',
                line: loc?.line,
                // without the file name and location, which are shown on their own
                message: (error instanceof Error ? error.message : String(error))
                    .replace(/^Error transforming [^:]+: /, '')
                    .replace(/ \(\d+:\d+\)$/, ''),
            },
            ok: false,
        };
    }

    const exports: Record<string, unknown> = {};
    let Component: unknown;
    try {
        // oxlint-disable-next-line typescript/no-implied-eval -- running the visitor’s own code is the point
        new Function(...PARAMETERS, `${code}\n//# sourceURL=${moduleName}`)(
            requireModule,
            exports,
            createLoopGuard(),
        );
        // inside the try: the module can define it as a getter that throws
        Component = exports.default;
    } catch (error) {
        return { error: toRuntimeError(error, moduleName), ok: false };
    }

    if (!isComponent(Component)) {
        return {
            error: {
                kind: 'runtime',
                message:
                    'Export the component to render as the default export: export default function Example() { … }',
            },
            ok: false,
        };
    }
    return { Component, ok: true };
}

/** whether the named module’s code was on the stack when an error was thrown */
export function isFromModule(error: unknown, moduleName: string) {
    return getFramePattern(moduleName).test(getFrames(error));
}

export function toRuntimeError(
    error: unknown,
    moduleName = DEFAULT_MODULE_NAME,
): LiveError {
    let message = String(error);
    // the site’s own errors, whose names would tell the visitor nothing
    if (error instanceof ImportError || error instanceof LoopLimitError)
        message = error.message;
    else if (error instanceof Error) message = `${error.name}: ${error.message}`;
    return { kind: 'runtime', line: getErrorLine(error, moduleName), message };
}

function getFramePattern(moduleName: string) {
    const escaped = moduleName.replaceAll(/[$()*+.?[\\\]^{|}]/g, String.raw`\$&`);
    return new RegExp(`${escaped}:(\\d+):(\\d+)`);
}

/**
 * The editor line an error was thrown from: its innermost frame in the
 * module. Columns aren’t reported: sucrase keeps lines, not columns.
 */
function getErrorLine(error: unknown, moduleName: string) {
    const match = getFramePattern(moduleName).exec(getFrames(error));
    if (match == null) return undefined;
    const line = Number(match[1]) - getLineOffset();
    return line >= 1 ? line : undefined;
}

function transformCode(source: string) {
    return transform(source, {
        filePath: 'Example.tsx',
        // keeps ?., ??, class fields and the like as written, which every
        // browser that runs the editor supports: compiled, ?. calls a helper
        // on line 1 with a loop of its own, which the loop guard would guard
        // too, so a trip in it would be reported at line 1
        disableESTransforms: true,
        jsxRuntime: 'automatic',
        production: true,
        transforms: ['typescript', 'jsx', 'imports'],
    }).code;
}

// the lines the engine puts before a new Function’s body (two in V8, none in
// some engines), measured once by throwing from the first line of one
function getLineOffset() {
    if (lineOffset != null) return lineOffset;
    lineOffset = 0;
    try {
        // oxlint-disable-next-line typescript/no-implied-eval -- a fixed probe
        new Function(
            ...PARAMETERS,
            `throw new Error();\n//# sourceURL=${PROBE_MODULE_NAME}`,
        )();
    } catch (error) {
        const match = getFramePattern(PROBE_MODULE_NAME).exec(getFrames(error));
        if (match != null) lineOffset = Number(match[1]) - 1;
    }
    return lineOffset;
}

// the stack without the message V8 starts it with, so a message that names
// the module can’t pass for a frame
function getFrames(error: unknown) {
    if (!(error instanceof Error)) return '';
    // a stack the visitor’s code replaced may be anything
    const stack: unknown = error.stack;
    if (typeof stack !== 'string') return '';
    const head = `${error.name}: ${error.message}`;
    return stack.startsWith(head) ? stack.slice(head.length) : stack;
}

function isComponent(value: unknown): value is ComponentType {
    if (typeof value === 'function') return true;
    // memo() and forwardRef() return objects tagged with $$typeof, as an
    // element (export default <Example />) is too
    return (
        typeof value === 'object' &&
        value != null &&
        '$$typeof' in value &&
        !isValidElement(value)
    );
}
