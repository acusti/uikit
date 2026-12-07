// What a forked Playground shows: the visitor’s code, what it renders, and
// (in its own tab) what React Compiler makes of it. Loaded on the first
// “Edit code”, so CodeMirror and sucrase stay off every page’s critical path.
import { Style } from '@acusti/styling';
import {
    Component,
    type ComponentType,
    type KeyboardEvent,
    type ReactNode,
    useEffect,
    useId,
    useLayoutEffect,
    useRef,
    useState,
} from 'react';

import CodeEditor from './CodeEditor.js';
import CompiledPanel from './CompiledPanel.js';
import { prefetchCompiler } from './compiler.js';
import {
    evaluate,
    type Evaluation,
    isFromModule,
    type LiveError,
    toRuntimeError,
} from './evaluate.js';
import liveSheet from './live.css?sheet';

/** how long typing pauses before the code runs again */
export const DEBOUNCE_MS = 300;

type BoundaryProps = {
    children: ReactNode;
    fallback?: ReactNode;
    onError?: (error: unknown) => void;
};

type GoodRun = { Component: ComponentType; id: number };

type Props = {
    /** the code to start from: the Playground’s generated JSX */
    initialCode: string;
    /** what the code renders, to name the editor and the preview */
    title: string;
};

type Run = { evaluation: Evaluation; id: number; source: string };

type Tab = 'code' | 'compiled';
const TABS: ReadonlyArray<{ id: Tab; label: string }> = [
    { id: 'code', label: 'Code' },
    { id: 'compiled', label: 'Compiled' },
];

class Boundary extends Component<BoundaryProps, { hasError: boolean }> {
    override state = { hasError: false };

    static getDerivedStateFromError() {
        return { hasError: true };
    }

    override componentDidCatch(error: unknown) {
        this.props.onError?.(error);
    }

    override render() {
        return this.state.hasError ? (this.props.fallback ?? null) : this.props.children;
    }
}

export default function LiveEditor({ initialCode, title }: Props) {
    const id = useId();
    // this editor’s own prefix for its modules’ names in stack traces: each
    // run gets its own, so an error from an earlier run’s timer isn’t taken
    // for the current run’s
    const [editorName] = useState(createEditorName);
    const [run, setRun] = useState<Run>(() => ({
        evaluation: evaluate(initialCode, getModuleName(editorName, 0)),
        id: 0,
        source: initialCode,
    }));
    // the last two runs that rendered: the latest is shown while the current
    // run can’t be, and the one before it if the latest fails after all (an
    // effect that throws runs after the run has committed)
    const [goodRuns, setGoodRuns] = useState<ReadonlyArray<GoodRun>>([]);
    // a runtime error after evaluation: in render, an effect or a handler
    const [runtimeError, setRuntimeError] = useState<{
        error: LiveError;
        id: number;
    } | null>(null);
    const failedRunRef = useRef<number>(undefined);
    // the run whose boundary caught an error, so its fallback is on screen
    const [failedRunId, setFailedRunId] = useState<number>();
    // the runs on screen: the current one, and the good one shown in its place
    const shownRunIdsRef = useRef<ReadonlyArray<number>>([run.id]);
    const nextRunIdRef = useRef(run.id + 1);
    const [tab, setTab] = useState<Tab>('code');
    const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
    // the source of the latest run, so an edit undone before the timer fires
    // doesn’t run the same code again
    const sourceRef = useRef(initialCode);
    const tabRefs = useRef(new Map<Tab, HTMLButtonElement>());

    useEffect(() => () => clearTimeout(timerRef.current), []);
    const good = goodRuns.at(-1);
    // in the commit itself: an event or timer can fire between a commit and
    // its passive effects, and must find the runs that are now on screen
    useLayoutEffect(() => {
        shownRunIdsRef.current = good == null ? [run.id] : [run.id, good.id];
    }, [good, run.id]);

    // Errors no boundary sees (an event handler, a timer, a promise) reach
    // the window; the module’s name in their stack says they’re this
    // editor’s. The preview stays as it is: it rendered.
    useEffect(() => {
        const report = (error: unknown) => {
            const [currentId] = shownRunIdsRef.current;
            const thrownBy = shownRunIdsRef.current.find((runId) =>
                isFromModule(error, getModuleName(editorName, runId)),
            );
            if (thrownBy == null) return;
            setRuntimeError({
                error: toRuntimeError(error, getModuleName(editorName, thrownBy)),
                id: currentId,
            });
        };
        const handleError = (event: ErrorEvent) => report(event.error);
        const handleRejection = (event: PromiseRejectionEvent) => report(event.reason);
        window.addEventListener('error', handleError);
        window.addEventListener('unhandledrejection', handleRejection);
        return () => {
            window.removeEventListener('error', handleError);
            window.removeEventListener('unhandledrejection', handleRejection);
        };
    }, [editorName]);

    const handleChange = (source: string) => {
        clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
            if (source === sourceRef.current) return;
            sourceRef.current = source;
            // here, not in the updater: it runs the visitor’s code, which
            // must run once per edit, and React may call an updater twice
            const runId = nextRunIdRef.current;
            nextRunIdRef.current += 1;
            const evaluation = evaluate(source, getModuleName(editorName, runId));
            setRun({ evaluation, id: runId, source });
        }, DEBOUNCE_MS);
    };

    // the visitor points at or focuses Compiled
    const handleCompiledIntent = () => prefetchCompilerFor(run.source);

    const handleTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        const index = TABS.findIndex((item) => item.id === tab);
        let next: number | undefined;
        if (event.key === 'ArrowRight') next = (index + 1) % TABS.length;
        else if (event.key === 'ArrowLeft')
            next = (index - 1 + TABS.length) % TABS.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = TABS.length - 1;
        if (next == null) return;
        event.preventDefault();
        setTab(TABS[next].id);
        tabRefs.current.get(TABS[next].id)?.focus();
    };

    const { evaluation } = run;
    const error = evaluation.ok
        ? runtimeError?.id === run.id
            ? runtimeError.error
            : undefined
        : evaluation.error;
    const errorId = `${id}-error`;
    const hintId = `${id}-hint`;
    let status = '';
    if (error != null)
        status = error.kind === 'transform' ? 'Syntax error' : 'Runtime error';
    else if (run.id > 0) status = 'The code runs.';
    const fallback =
        good == null ? null : (
            <Boundary key={`good-${good.id}`}>
                <good.Component />
            </Boundary>
        );

    return (
        <div className="live">
            <Style sheet={liveSheet} />
            <div aria-label={`${title}, live`} className="live-preview" role="group">
                {/* styled as the Playground’s instance is, so forked code
                    renders as the spec did (the Dropdown example’s fill) */}
                <div className="playground-instance">
                    {evaluation.ok ? (
                        <Boundary
                            fallback={fallback}
                            key={run.id}
                            onError={(caught) => {
                                failedRunRef.current = run.id;
                                setFailedRunId(run.id);
                                // it may have committed first (an effect threw)
                                setGoodRuns((runs) =>
                                    runs.filter((goodRun) => goodRun.id !== run.id),
                                );
                                setRuntimeError({
                                    error: toRuntimeError(
                                        caught,
                                        getModuleName(editorName, run.id),
                                    ),
                                    id: run.id,
                                });
                            }}
                        >
                            <evaluation.Component />
                            <OnCommit
                                onCommit={() => {
                                    if (failedRunRef.current === run.id) return;
                                    setGoodRuns((runs) =>
                                        runs.at(-1)?.id === run.id
                                            ? runs
                                            : [
                                                  ...runs.slice(-1),
                                                  {
                                                      Component: evaluation.Component,
                                                      id: run.id,
                                                  },
                                              ],
                                    );
                                }}
                            />
                        </Boundary>
                    ) : (
                        fallback
                    )}
                </div>
            </div>
            {/* only the state, so typing isn’t narrated error by error; the
                details are the editor’s description */}
            <p aria-live="polite" className="visually-hidden">
                {status}
            </p>
            <div className="live-status" id={errorId}>
                {error == null ? null : (
                    <div className="live-error">
                        <p className="live-error-heading">
                            {error.kind === 'transform'
                                ? 'Syntax error'
                                : 'Runtime error'}
                            {error.line == null ? null : (
                                <>
                                    {' '}
                                    on line {error.line}
                                    {error.column == null
                                        ? null
                                        : `, column ${error.column}`}
                                </>
                            )}
                        </p>
                        <pre className="live-error-message">{error.message}</pre>
                        {/* only when the current run isn’t on screen: not when
                            it rendered and then a handler threw, whether or not
                            it has been promoted to good yet */}
                        {good == null ||
                        (evaluation.ok && failedRunId !== run.id) ? null : (
                            <p className="live-error-note">
                                The preview shows the last version that worked.
                            </p>
                        )}
                    </div>
                )}
            </div>
            <div className="live-tabs">
                {/* oxlint-disable-next-line jsx-a11y/interactive-supports-focus -- the tabs inside take focus */}
                <div
                    aria-label={`${title} code`}
                    className="live-tablist"
                    onKeyDown={handleTabKeyDown}
                    role="tablist"
                >
                    {TABS.map((item) => (
                        <button
                            aria-controls={`${id}-${item.id}-panel`}
                            aria-selected={tab === item.id}
                            className="live-tab"
                            id={`${id}-${item.id}-tab`}
                            key={item.id}
                            onClick={() => setTab(item.id)}
                            onFocus={
                                item.id === 'compiled' ? handleCompiledIntent : undefined
                            }
                            onPointerEnter={
                                item.id === 'compiled' ? handleCompiledIntent : undefined
                            }
                            ref={(element) => {
                                if (element == null) tabRefs.current.delete(item.id);
                                else tabRefs.current.set(item.id, element);
                            }}
                            role="tab"
                            tabIndex={tab === item.id ? 0 : -1}
                            type="button"
                        >
                            {item.label}
                        </button>
                    ))}
                </div>
                {tab === 'code' ? (
                    <p className="live-hint" id={hintId}>
                        Esc then Tab leaves the editor
                    </p>
                ) : null}
            </div>
            <div
                aria-labelledby={`${id}-code-tab`}
                className="live-panel"
                hidden={tab !== 'code'}
                id={`${id}-code-panel`}
                role="tabpanel"
            >
                <CodeEditor
                    aria-describedby={`${errorId} ${hintId}`}
                    aria-label={`${title} code`}
                    errorLine={error?.line}
                    onChange={handleChange}
                    value={initialCode}
                />
            </div>
            <div
                aria-labelledby={`${id}-compiled-tab`}
                className="live-panel"
                hidden={tab !== 'compiled'}
                id={`${id}-compiled-panel`}
                role="tabpanel"
            >
                {/* mounted only while open: it loads the compiler on demand */}
                {tab === 'compiled' ? (
                    <CompiledPanel source={run.source} title={title} />
                ) : null}
            </div>
        </div>
    );
}

let editorCount = 0;

function createEditorName() {
    editorCount += 1;
    return `live-${editorCount}`;
}

function getModuleName(editorName: string, runId: number) {
    return `${editorName}.${runId}.tsx`;
}

/** calls onCommit once its siblings have committed: they rendered */
function OnCommit({ onCommit }: { onCommit: () => void }) {
    const onCommitRef = useRef(onCommit);
    useEffect(() => {
        // after the commit’s other effects: one that throws makes the boundary
        // render its fallback, which unmounts this first, so a run that fails
        // in an effect is never promoted (and mounted again as the fallback)
        const timer = setTimeout(() => onCommitRef.current(), 0);
        return () => clearTimeout(timer);
    }, []);
    return null;
}

// starts downloading the compiler unless the build compiled `source`, which
// the Compiled tab then shows without one. The lookup loads as compile()
// loads it, outside the component, where React Compiler can’t follow import(),
// and a failure to load it is left for compile() to report once the tab opens.
function prefetchCompilerFor(source: string) {
    void import('./precompiled.js')
        .then(({ getPrecompiled }) => {
            if (getPrecompiled(source) == null) prefetchCompiler();
        })
        .catch(() => undefined);
}
