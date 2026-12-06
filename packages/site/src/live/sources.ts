// The sources the build compiles for the Compiled tab and any page that
// shows compiled code: each Playground’s starting code, and the compiler
// demo’s examples. It runs at build time only (vite.config.js imports it), so
// a source can as well come from a file read here.
import { registry } from '../playground/entries.js';
import { getCode, sanitizeProps } from '../playground/registry.js';

// read as modules, not with readFileSync, so that each is a dependency of
// this module: editing or adding an example in dev recompiles the sources
const EXAMPLES = import.meta.glob<string>('../demos/compiler/examples/*.tsx', {
    eager: true,
    import: 'default',
    query: '?raw',
});

export function getShippedSources() {
    return [
        ...[...registry.values()].map((entry) =>
            getCode(entry, sanitizeProps(entry, entry.example)),
        ),
        ...getExampleSources(),
    ];
}

/** the compiler demo’s examples, which demos/compiler/examples.ts imports as text */
export function getExampleSources() {
    return Object.keys(EXAMPLES)
        .toSorted((first, second) => (first < second ? -1 : 1))
        .map((path) => EXAMPLES[path]);
}
