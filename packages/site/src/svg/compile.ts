// How the SVG playground’s worker compiles a generated component module,
// shared with the stand-in tests run in its place (inlineWorker.ts), so
// both answer alike.
import { getTransformErrorMessage, transformModule } from '../live/transform.js';
import type { CompileResult } from './optimizer.js';

/** compiles a module as the live editor does, or says why it couldn’t */
export function compileModule(code: string): CompileResult {
    try {
        return { compiled: transformModule(code) };
    } catch (error) {
        return { compileError: getTransformErrorMessage(error) };
    }
}
