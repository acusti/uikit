// What the build compiled: every source getShippedSources() lists, run
// through the plugin’s transform with its diagnostics and highlighted, keyed
// by source text. A page can show one with no compiler at all; the Compiled
// tab looks here before it starts the WASM worker.
import compiledSources from 'virtual:compiled-sources';

export type Precompiled = (typeof compiledSources)[string];

/** the build’s output for a source, if it compiled that exact text */
export function getPrecompiled(source: string): Precompiled | undefined {
    return Object.hasOwn(compiledSources, source) ? compiledSources[source] : undefined;
}
