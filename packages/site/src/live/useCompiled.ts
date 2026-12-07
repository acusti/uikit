// What the compiler makes of a source, following the source as it changes:
// the Compiled tab and the compiler demo’s editor both show it. A source the
// build compiled resolves without the compiler; anything else waits for the
// WASM worker.
import { useEffect, useState } from 'react';

import { compile, type CompileResult } from './compiler.js';

export type Compiled = { result: CompileResult; source: string };

/**
 * the latest result, with the source it’s for (which lags the source while
 * an edit compiles), and the latest whose code compiled, to show meanwhile
 * @param initial the result for the first source, if the caller has it
 */
export function useCompiled(source: string, initial?: Compiled) {
    const [latest, setLatest] = useState<Compiled | null>(initial ?? null);
    const [lastCompiled, setLastCompiled] = useState<Compiled | null>(
        initial != null && hasCode(initial.result) ? initial : null,
    );

    useEffect(() => {
        let isCurrent = true;
        compile(source).then(
            (result) => {
                if (!isCurrent) return;
                setLatest({ result, source });
                if (hasCode(result)) setLastCompiled({ result, source });
            },
            (error: unknown) => {
                if (isCurrent) {
                    setLatest({ result: { failedToStart: String(error) }, source });
                }
            },
        );
        return () => {
            isCurrent = false;
        };
    }, [source]);

    return { lastCompiled, latest };
}

/** whether the compiler gave code back, not a crash, a failure or no output */
function hasCode(result: CompileResult) {
    return 'code' in result && !result.fatal;
}
