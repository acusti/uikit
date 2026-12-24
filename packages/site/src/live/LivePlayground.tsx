// A Playground whose “Edit code” works: it forks the instance into the live
// editor, and “Reset” returns to the spec. The editor’s chunk (CodeMirror and
// sucrase) loads only for a visitor who means to edit: when they point at or
// focus “Edit code”, so it’s usually in by the time they click. “Copy link”
// shares the props, and a page opened with a link starts from its props; an
// edited copy of the code never goes in a link.
import { lazy, Suspense, useState } from 'react';

import Playground from '../playground/Playground.js';
import type { RegistryEntry } from '../playground/registry.js';
import CopyLink from './CopyLink.js';
import OpenNotice from './OpenNotice.js';
import useShareLink from './useShareLink.js';

const loadLiveEditor = () => import('./LiveEditor.js');
// a chunk that fails to load (offline, or replaced by a deploy) renders a
// note instead of throwing: there’s no boundary above a Playground, and the
// browser won’t fetch a failed module again until the page reloads
const LiveEditor = lazy(() =>
    loadLiveEditor().catch((error: unknown) => {
        // the note doesn’t say why; the console should
        console.error(error);
        return { default: EditorUnavailable };
    }),
);

type Props = { entry: RegistryEntry };

/** the code a fork started from, and a count that remounts the editor */
type Fork = { code: string; id: number };

export default function LivePlayground({ entry }: Props) {
    const [fork, setFork] = useState<Fork | null>(null);
    const { clearLink, copyLink, dismissNotice, linkedSpec, openNotice, playgroundRef } =
        useShareLink({
            entry,
            onOpen: () => setFork(null),
        });

    return (
        <>
            <Playground
                entry={entry}
                forked={
                    fork == null ? null : (
                        <Suspense
                            fallback={
                                <p className="playground-loading" role="status">
                                    Loading the editor…
                                </p>
                            }
                        >
                            <LiveEditor
                                initialCode={fork.code}
                                key={fork.id}
                                title={entry.type}
                            />
                        </Suspense>
                    )
                }
                linkedSpec={linkedSpec}
                mode={fork == null ? 'spec' : 'forked'}
                onEditCode={(code) =>
                    setFork((current) => ({ code, id: (current?.id ?? 0) + 1 }))
                }
                onEditCodeIntent={prefetchLiveEditor}
                onReset={() => {
                    setFork(null);
                    clearLink();
                }}
                ref={playgroundRef}
                renderCopyLink={(values) => (
                    <CopyLink disabled={fork != null} onCopy={() => copyLink(values)} />
                )}
            />
            <OpenNotice message={openNotice} onDismiss={dismissNotice} />
        </>
    );
}

function EditorUnavailable() {
    return (
        <p className="playground-loading" role="alert">
            The code editor couldn’t load. Reload the page to try again.
        </p>
    );
}

// starts the editor’s download; the lazy component’s own import then finds
// the module loading or loaded (a failure is reported by that import)
function prefetchLiveEditor() {
    void loadLiveEditor().catch(() => undefined);
}
