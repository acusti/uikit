// The sources the build compiles for the Compiled tab and any page that
// shows compiled code: each Playground’s starting code, so far. It runs at
// build time only (vite.config.js imports it), so a source can as well come
// from a file read here.
import { registry } from '../playground/entries.js';
import { getCode, sanitizeProps } from '../playground/registry.js';

export function getShippedSources() {
    return [...registry.values()].map((entry) =>
        getCode(entry, sanitizeProps(entry, entry.example)),
    );
}
