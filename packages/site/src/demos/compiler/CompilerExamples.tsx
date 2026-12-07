// Before and after: a component or hook as written, beside the code
// @acusti/vite-plugin-react-compiler emits for it and the compiler’s reasons
// for anything it skipped, all compiled when the site was built. “Edit code”
// swaps in the live editor (ExampleEditor.tsx), which compiles each edit.
import { Style } from '@acusti/styling';
import { lazy, Suspense, useId, useState } from 'react';

import Highlighted from '../../Highlighted.js';
import { getPrecompiled } from '../../live/precompiled.js';
import DemoFrame from '../DemoFrame.js';
import toolchainSheet from '../toolchain/toolchain.css?sheet';
import { CompilerNote } from './CompilerNote.js';
import { compilerExamples } from './examples.js';

const loadExampleEditor = () => import('./ExampleEditor.js');
// a chunk that fails to load (offline, or replaced by a deploy) renders a
// note instead of throwing
const ExampleEditor = lazy(() =>
    loadExampleEditor().catch((error: unknown) => {
        console.error(error);
        return { default: EditorUnavailable };
    }),
);

export default function CompilerExamples() {
    const id = useId();
    const [index, setIndex] = useState(0);
    const [isEditing, setIsEditing] = useState(false);
    const example = compilerExamples[index];
    const compiled = getPrecompiled(example.source);
    return (
        <DemoFrame
            actions={
                isEditing ? (
                    <button
                        className="playground-button"
                        onClick={() => setIsEditing(false)}
                        type="button"
                    >
                        Reset
                    </button>
                ) : (
                    <button
                        className="playground-button"
                        onClick={() => setIsEditing(true)}
                        onFocus={prefetchExampleEditor}
                        onPointerEnter={prefetchExampleEditor}
                        type="button"
                    >
                        Edit code
                    </button>
                )
            }
            lede="Each example as written, and as this site’s build compiled it: every value worth keeping goes in a cache, recomputed only when what it reads changes. When the compiler skips a component, it says why. Edit one to see what the compiler makes of your change."
            title={isEditing ? 'Compiled as you edit' : 'Compiled at build time'}
        >
            <Style sheet={toolchainSheet} />
            <div aria-label="Example" className="demo-options" role="group">
                {compilerExamples.map((item, itemIndex) => (
                    <button
                        aria-pressed={itemIndex === index}
                        className="demo-option"
                        key={item.id}
                        // an editor open on another example starts over on this
                        // one (keyed by it); the one already open keeps its edit
                        onClick={() => setIndex(itemIndex)}
                        type="button"
                    >
                        {item.title}
                    </button>
                ))}
            </div>
            {isEditing ? (
                <Suspense
                    fallback={
                        <p className="demo-body" role="status">
                            Loading the editor…
                        </p>
                    }
                >
                    <ExampleEditor
                        initialResult={compiled}
                        initialSource={example.source}
                        key={example.id}
                        title={example.title}
                    />
                </Suspense>
            ) : (
                <>
                    <div className="demo-cells toolchain-code-cells">
                        <div className="demo-cell">
                            <h4 className="playground-label" id={`${id}-source`}>
                                As written
                            </h4>
                            <Highlighted
                                aria-labelledby={`${id}-source`}
                                className="demo-code demo-code-ink toolchain-code"
                                // the build highlighted each example it compiled
                                segments={
                                    compiled?.sourceHighlighted ?? [[example.source, '']]
                                }
                            />
                        </div>
                        <div className="demo-cell">
                            <h4 className="playground-label">As compiled</h4>
                            {compiled == null ? (
                                <p className="demo-body">
                                    The build didn’t compile this example: it’s missing
                                    from live/sources.ts.
                                </p>
                            ) : (
                                <Highlighted
                                    aria-label={`${example.title}, compiled by React Compiler`}
                                    className="demo-code demo-code-ink toolchain-code"
                                    segments={compiled.highlighted}
                                />
                            )}
                        </div>
                    </div>
                    {compiled == null ? null : (
                        <CompilerNote
                            code={compiled.code}
                            errors={compiled.errors}
                            fatal={compiled.fatal}
                            source={example.source}
                        />
                    )}
                </>
            )}
        </DemoFrame>
    );
}

function EditorUnavailable() {
    return (
        <p className="demo-body" role="alert">
            The code editor couldn’t load. Reload the page to try again.
        </p>
    );
}

// starts the editor’s download; the lazy component’s own import then finds
// the module loading or loaded (a failure is reported by that import)
function prefetchExampleEditor() {
    void loadExampleEditor().catch(() => undefined);
}
