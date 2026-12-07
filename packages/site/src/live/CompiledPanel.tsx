// The “Compiled” tab: what @acusti/vite-plugin-react-compiler emits for the
// code being edited, and the compiler’s reasons for anything it skipped. It
// follows the code (already debounced by the editor) while it’s open.
import type { OxcError } from '@oxc-transform-react/binding-wasm32-wasip1';

import Highlighted from '../Highlighted.js';
import { highlight } from './highlight.js';
import { getPosition } from './position.js';
import { useCompiled } from './useCompiled.js';

type Props = { source: string; title: string };

export default function CompiledPanel({ source, title }: Props) {
    const { latest: state } = useCompiled(source);

    if (state == null) {
        return (
            <p className="live-compiled-status" role="status">
                Loading the compiler…
            </p>
        );
    }

    const { result } = state;
    const isStale = state.source !== source;
    if ('failedToStart' in result) {
        return (
            <div className="live-error" role="status">
                <p className="live-error-heading">
                    The compiler couldn’t load. Check your connection, then open this tab
                    again.
                </p>
                <pre className="live-error-message">{result.failedToStart}</pre>
            </div>
        );
    }
    if ('crashed' in result) {
        return (
            <div className="live-error" role="status">
                <p className="live-error-heading">The compiler crashed</p>
                <pre className="live-error-message">{result.crashed}</pre>
            </div>
        );
    }

    // the import the compiler adds to any module it memoizes
    const isMemoized = /^import .* from ["']react\/compiler-runtime["'];?$/m.test(
        result.code,
    );
    return (
        <div className="live-compiled" aria-busy={isStale}>
            <p className="live-compiled-status" role="status">
                {result.fatal
                    ? 'The compiler couldn’t compile this code.'
                    : isMemoized
                      ? 'React Compiler memoized this code.'
                      : 'React Compiler left this code as it was.'}
            </p>
            {result.errors.length > 0 ? (
                <ul className="live-diagnostics">
                    {result.errors.map((error, index) => (
                        <Diagnostic error={error} key={index} source={state.source} />
                    ))}
                </ul>
            ) : null}
            {result.fatal ? null : (
                <Highlighted
                    aria-label={`${title} code, compiled by React Compiler`}
                    className="live-compiled-code"
                    segments={result.highlighted ?? highlight(result.code)}
                />
            )}
        </div>
    );
}

function Diagnostic({ error, source }: { error: OxcError; source: string }) {
    const label = error.labels[0];
    const position = label == null ? undefined : getPosition(source, label.start);
    return (
        <li className="live-diagnostic">
            {position == null ? null : (
                <span className="live-diagnostic-position">
                    Line {position.line}, column {position.column} of your code:{' '}
                </span>
            )}
            {error.message}
            {error.helpMessage == null ? null : (
                <span className="live-diagnostic-help"> {error.helpMessage}</span>
            )}
        </li>
    );
}
