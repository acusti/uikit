// The modules code in the live editor can import. Sucrase’s imports
// transform turns each import into a require() call, and this is the
// require it gets: a fixed map from specifier to module, so the visitor’s
// code reaches React and every @acusti package the site depends on, and
// nothing else. It scopes imports; it isn’t a sandbox (see “Sharing” in
// plans/showcase-site.md for why that’s enough).
//
// A namespace import keeps every export of a module, and a module the main
// bundle also uses stays in that bundle, so each package here costs every
// page its unused exports. That’s why @acusti/uikit-stage (14 KB) waits for
// the Stage (W5), which is what needs it in the scope.
import * as cssValueInput from '@acusti/css-value-input';
import * as cssValues from '@acusti/css-values';
import * as datePicker from '@acusti/date-picker';
import * as dropdown from '@acusti/dropdown';
import * as inputText from '@acusti/input-text';
import * as matchmaking from '@acusti/matchmaking';
import * as parsing from '@acusti/parsing';
import * as styling from '@acusti/styling';
import * as textual from '@acusti/textual';
import * as uniquify from '@acusti/uniquify';
import * as useKeyboardEvents from '@acusti/use-keyboard-events';
import * as react from 'react';
import * as jsxRuntime from 'react/jsx-runtime';

// marked as ES modules, so sucrase’s interop reads a default import from
// `default` rather than wrapping the whole namespace in one
function asModule(namespace: object): Readonly<Record<string, unknown>> {
    return Object.freeze({ ...namespace, __esModule: true });
}

const MODULES: ReadonlyMap<string, Readonly<Record<string, unknown>>> = new Map([
    ['@acusti/css-value-input', asModule(cssValueInput)],
    ['@acusti/css-values', asModule(cssValues)],
    ['@acusti/date-picker', asModule(datePicker)],
    ['@acusti/dropdown', asModule(dropdown)],
    ['@acusti/input-text', asModule(inputText)],
    ['@acusti/matchmaking', asModule(matchmaking)],
    ['@acusti/parsing', asModule(parsing)],
    ['@acusti/styling', asModule(styling)],
    ['@acusti/textual', asModule(textual)],
    ['@acusti/uniquify', asModule(uniquify)],
    ['@acusti/use-keyboard-events', asModule(useKeyboardEvents)],
    ['react', asModule(react)],
    // what sucrase’s automatic JSX runtime imports
    ['react/jsx-runtime', asModule(jsxRuntime)],
]);

/** the specifiers a visitor can import, as the error for any other lists them */
export const IMPORTABLE = [...MODULES.keys()].filter(
    (specifier) => specifier !== 'react/jsx-runtime',
);

export class ImportError extends Error {
    override name = 'ImportError';
}

export function requireModule(specifier: string) {
    const module = MODULES.get(specifier);
    if (module == null) {
        throw new ImportError(
            `Can’t import '${specifier}'. The editor can import ${IMPORTABLE.map((name) => `'${name}'`).join(', ')}.`,
        );
    }
    return module;
}
