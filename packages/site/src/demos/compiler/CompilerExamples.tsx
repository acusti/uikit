// Before and after: a component or hook as written, beside the code
// @acusti/vite-plugin-react-compiler emits for it and the compiler’s reasons
// for anything it skipped, all compiled when the site was built.
import { Style } from '@acusti/styling';
import { useId, useState } from 'react';

import { getPosition } from '../../live/position.js';
import Highlighted from '../../live/Highlighted.js';
import { getPrecompiled } from '../../live/precompiled.js';
import DemoFrame from '../DemoFrame.js';
import toolchainSheet from '../toolchain/toolchain.css?sheet';
import { compilerExamples } from './examples.js';

type Diagnostic = NonNullable<ReturnType<typeof getPrecompiled>>['errors'][number];

export default function CompilerExamples() {
    const id = useId();
    const [index, setIndex] = useState(0);
    const example = compilerExamples[index];
    const compiled = getPrecompiled(example.source);
    return (
        <DemoFrame
            lede="Each example as written, and as this site’s build compiled it: every value worth keeping goes in a cache, recomputed only when what it reads changes. When the compiler skips a component, it says why."
            title="Compiled at build time"
        >
            <Style sheet={toolchainSheet} />
            <div aria-label="Example" className="demo-options" role="group">
                {compilerExamples.map((item, itemIndex) => (
                    <button
                        aria-pressed={itemIndex === index}
                        className="demo-option"
                        key={item.id}
                        onClick={() => setIndex(itemIndex)}
                        type="button"
                    >
                        {item.title}
                    </button>
                ))}
            </div>
            <div className="demo-cells toolchain-code-cells">
                <div className="demo-cell">
                    <h4 className="playground-label" id={`${id}-source`}>
                        As written
                    </h4>
                    <pre
                        aria-labelledby={`${id}-source`}
                        className="demo-code toolchain-code"
                        // focusable so a keyboard can scroll it
                        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
                        tabIndex={0}
                    >
                        {example.source}
                    </pre>
                </div>
                <div className="demo-cell">
                    <h4 className="playground-label">As compiled</h4>
                    {compiled == null ? (
                        <p className="demo-body">
                            The build didn’t compile this example: it’s missing from
                            live/sources.ts.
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
                <div className="toolchain-note">
                    <p>{getSummary(compiled.code)}</p>
                    {compiled.errors.length > 0 ? (
                        <ul className="toolchain-diagnostics">
                            {groupDiagnostics(example.source, compiled.errors).map(
                                (group) => (
                                    <li key={group.message}>
                                        {group.positions.join('; ')}: {group.message}.
                                        {group.help == null ? null : ` ${group.help}`}
                                    </li>
                                ),
                            )}
                        </ul>
                    ) : null}
                </div>
            )}
        </DemoFrame>
    );
}

/** how many cache slots a compiled function asks for, from its first _c(n) */
export function getCacheSize(compiled: string) {
    const match = /\b_c\((\d+)\)/.exec(compiled);
    return match == null ? 0 : Number(match[1]);
}

function getSummary(code: string) {
    const slots = getCacheSize(code);
    if (slots === 0) {
        return 'The compiler left this one as it was, for the reasons below. It still works: it just re-renders as it always did.';
    }
    return (
        <>
            <code>_c({slots})</code> gives it a cache of {slots} slots: each{' '}
            <code>if</code> compares what a value reads with what it read last render, and
            reuses the value when nothing changed.
        </>
    );
}

/**
 * the diagnostics by message, each with every place it applies, so the
 * compiler’s help for a repeated one shows once
 */
function groupDiagnostics(source: string, errors: ReadonlyArray<Diagnostic>) {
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
