// What the compiler demo says under its two panes, for the build’s output
// and for a visitor’s edit alike: what the cache does, or why there is none,
// and each of the compiler’s diagnostics. It needs no compiler and no parser,
// so the demo loads none until a visitor edits.
import type { OxcError } from '@oxc-transform-react/binding-wasm32-wasip1';

import { getPosition } from '../../live/position.js';

type NoteProps = {
    /** the compiled code */
    code: string;
    errors: ReadonlyArray<OxcError>;
    /** whether the compiler gave up on the source */
    fatal?: boolean;
    /** the source the diagnostics’ positions are in */
    source: string;
};

export function CompilerNote({ code, errors, fatal = false, source }: NoteProps) {
    return (
        <div className="toolchain-note">
            <p>{getSummary(code, errors.length > 0, fatal)}</p>
            {errors.length > 0 ? (
                <ul className="toolchain-diagnostics">
                    {groupDiagnostics(source, errors).map((group) => (
                        <li key={group.message}>
                            {group.positions.length === 0
                                ? null
                                : `${group.positions.join('; ')}: `}
                            {group.message}.{group.help == null ? null : ` ${group.help}`}
                        </li>
                    ))}
                </ul>
            ) : null}
        </div>
    );
}

/**
 * the cache size of each function the compiler memoized, from the
 * `const $ = _c(n)` it opens each with: only in a module that imports _c
 * from the compiler’s runtime, so text a visitor typed doesn’t count
 */
export function getCacheSizes(compiled: string): Array<number> {
    if (
        !/^import \{ c as _c \} from ["']react\/compiler-runtime["'];?$/m.test(compiled)
    ) {
        return [];
    }
    return [...compiled.matchAll(/\bconst \$\d*\s*=\s*_c\((\d+)\);/g)].map((match) =>
        Number(match[1]),
    );
}

function getSummary(code: string, hasErrors: boolean, fatal: boolean) {
    if (fatal) return 'The compiler couldn’t compile this code, for the reasons below.';
    const sizes = getCacheSizes(code);
    if (sizes.length === 0) {
        return hasErrors
            ? 'The compiler left this one as it was, for the reasons below. It still works: it just re-renders as it always did.'
            : 'The compiler left this as it was: it found no component or hook to memoize.';
    }
    const comparison = (
        <>
            {' '}
            <code>if</code> compares what a value reads with what it read last render, and
            reuses the value when nothing changed.
        </>
    );
    if (sizes.length === 1) {
        return (
            <>
                <code>_c({sizes[0]})</code> gives it a cache of {sizes[0]} slots: each
                {comparison}
            </>
        );
    }
    return (
        <>
            Each of its {sizes.length} memoized functions gets a cache of its own (
            {sizes.map((size, index) => (
                // the sizes never reorder
                // oxlint-disable-next-line react/no-array-index-key
                <span key={index}>
                    {index === 0 ? null : ', '}
                    <code>_c({size})</code>
                </span>
            ))}
            ): each{comparison}
        </>
    );
}

/**
 * the diagnostics by message, each with every place it applies, so the
 * compiler’s help for a repeated one shows once
 */
function groupDiagnostics(source: string, errors: ReadonlyArray<OxcError>) {
    const groups = new Map<
        string,
        { help?: string; message: string; positions: Array<string> }
    >();
    for (const error of errors) {
        let group = groups.get(error.message);
        if (group == null) {
            const help = error.helpMessage?.trim();
            group = {
                help:
                    help == null || help === ''
                        ? undefined
                        : help.replace(/[^.]$/, '$&.'),
                message: error.message,
                positions: [],
            };
            groups.set(error.message, group);
        }
        const label = error.labels[0];
        if (label != null) {
            const { column, line } = getPosition(source, label.start);
            group.positions.push(
                `${group.positions.length === 0 ? 'Line' : 'line'} ${line}, column ${column}`,
            );
        }
    }
    return [...groups.values()];
}
