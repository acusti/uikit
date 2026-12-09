// How a module of TSX becomes code the live runtime can run: sucrase strips
// its types, compiles its JSX to the automatic runtime and turns its imports
// into require() calls. The live editor runs it on the main thread
// (evaluate.ts), and the SVG playground’s worker on a visitor’s generated
// component (src/svg/optimizer.worker.ts), so both compile alike.
import { transform } from 'sucrase';

export function transformModule(source: string) {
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

/** a transform error’s message without the file name and position, which are shown on their own */
export function getTransformErrorMessage(error: unknown) {
    return (error instanceof Error ? error.message : String(error))
        .replace(/^Error transforming [^:]+: /, '')
        .replace(/ \(\d+:\d+\)$/, '');
}
