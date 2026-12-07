// The compiler demo while a visitor edits an example: the example in the
// live editor, and what React Compiler makes of each edit, compiled in the
// browser by the same bindings the build uses (a WASM worker, which loads
// once the first edit needs it). The demo loads this module, and with it
// CodeMirror and the highlighter, only once a visitor means to edit.
import { Style } from '@acusti/styling';
import { useEffect, useId, useRef, useState } from 'react';

import Highlighted from '../../Highlighted.js';
import CodeEditor from '../../live/CodeEditor.js';
import { type CompileResult, prefetchCompiler } from '../../live/compiler.js';
import { highlight } from '../../live/highlight.js';
import liveSheet from '../../live/live.css?sheet';
import { useCompiled } from '../../live/useCompiled.js';
import { CompilerNote } from './CompilerNote.js';

/** how long typing pauses before an edit compiles */
const DEBOUNCE_MS = 300;

type Props = {
    /** what the build made of the example, which the editor starts from */
    initialResult?: CompileResult;
    initialSource: string;
    title: string;
};

export default function ExampleEditor({ initialResult, initialSource, title }: Props) {
    const id = useId();
    const [source, setSource] = useState(initialSource);
    const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
    const { lastCompiled, latest } = useCompiled(
        source,
        initialResult == null
            ? undefined
            : { result: initialResult, source: initialSource },
    );

    useEffect(() => () => clearTimeout(timerRef.current), []);

    const handleChange = (value: string) => {
        // code the build didn’t compile needs the compiler: start fetching it
        // while typing pauses (an example as written never does)
        if (value !== initialSource) prefetchCompiler();
        clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => setSource(value), DEBOUNCE_MS);
    };

    const result = latest?.result;
    const isStale = latest != null && latest.source !== source;
    const hintId = `${id}-hint`;
    return (
        <>
            <Style sheet={liveSheet} />
            {/* a container, so the panes go side by side, the compiled one as
                tall as the editor, by the space the demo has */}
            <div className="toolchain-editor">
                <div className="demo-cells toolchain-editor-cells">
                    <div className="demo-cell">
                        {/* the hint beside the label, so both panes end level; it shows
                            while the editor has focus (toolchain.css) */}
                        <div className="toolchain-editor-label">
                            <h4 className="playground-label">As written</h4>
                            <p className="live-hint" id={hintId}>
                                Esc then Tab leaves the editor
                            </p>
                        </div>
                        <CodeEditor
                            aria-describedby={hintId}
                            aria-label={`${title}, as written`}
                            onChange={handleChange}
                            value={initialSource}
                        />
                    </div>
                    <div aria-busy={isStale} className="demo-cell">
                        <h4 className="playground-label">As compiled</h4>
                        <p className="toolchain-compile-status" role="status">
                            {result == null
                                ? 'Loading the compiler…'
                                : // a failure or crash belongs to the older source:
                                  // a retry compiles like any other edit
                                  isStale
                                  ? 'Compiling your edit…'
                                  : 'failedToStart' in result
                                    ? 'The compiler couldn’t load. Check your connection, then edit the code again.'
                                    : 'crashed' in result
                                      ? `The compiler crashed on this code: ${result.crashed}`
                                      : result.fatal
                                        ? 'This edit doesn’t compile. Here is the last code that did.'
                                        : null}
                        </p>
                        {lastCompiled == null ||
                        !('code' in lastCompiled.result) ? null : (
                            <Highlighted
                                aria-label={`${title}, compiled by React Compiler`}
                                className="demo-code demo-code-ink toolchain-code toolchain-code-fill"
                                segments={
                                    lastCompiled.result.highlighted ??
                                    highlight(lastCompiled.result.code)
                                }
                            />
                        )}
                    </div>
                </div>
            </div>
            {latest == null || !('code' in latest.result) ? null : (
                <CompilerNote
                    code={latest.result.code}
                    errors={latest.result.errors}
                    fatal={latest.result.fatal}
                    source={latest.source}
                />
            )}
        </>
    );
}
