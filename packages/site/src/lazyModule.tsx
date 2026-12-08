// A component in a chunk of its own, so the entry every page loads leaves
// out what only some pages show. The prerender resolves it like any other
// component, and lists its chunks as module preloads in the page’s <head>,
// so the browser fetches them alongside the entry and hydration doesn’t wait
// on a second round trip.
//
// No Suspense boundary goes around one. While the chunk loads, hydration
// waits with the prerendered HTML on screen, and a client navigation keeps
// the page it’s leaving until the next one can render.
//
// It’s for what a page renders with it, not for what appears on
// interaction: after hydration, a failed load reloads the page, which would
// lose whatever the visitor had done there (the editors load their own
// chunks and show a note instead).
import { type ComponentType, createContext, lazy, use } from 'react';
import { preloadModule } from 'react-dom';

/**
 * The URLs of the chunks each lazy module needs, by its path from the site
 * root (as the client build’s manifest names it). Only the prerender
 * provides them: on the client, the page’s HTML already has its preloads.
 */
export const ModulePreloads = createContext<Readonly<
    Record<string, ReadonlyArray<string>>
> | null>(null);

export type LazyModule<P extends object> = ComponentType<P> & {
    /** imports the module */
    load: () => Promise<{ default: ComponentType<P> }>;
    /** the module’s path from the site root, e.g. src/demos/data/TextualTryIt.tsx */
    path: string;
};

export function lazyModule<P extends object>(
    path: string,
    load: () => Promise<{ default: ComponentType<P> }>,
): LazyModule<P> {
    const Lazy = lazy(() => load().catch(handleLoadError<P>));
    function LazyComponent(props: P) {
        const preloads = use(ModulePreloads);
        if (preloads != null) {
            const hrefs = preloads[path];
            // a path that names no chunk would leave the page without its
            // preloads, and hydration waiting on a second round trip
            if (hrefs == null) {
                throw new Error(`The client build has no chunk for ${path}`);
            }
            for (const href of hrefs) preloadModule(href);
        }
        return <Lazy {...props} />;
    }
    return Object.assign(LazyComponent, { load, path });
}

// whether the page has hydrated, so a chunk that fails to load now does so
// on a client navigation rather than on the page’s first load
let hasHydrated = false;

/** called once the page has hydrated (App’s first effect) */
export function markHydrated() {
    hasHydrated = true;
}

/**
 * A chunk that fails to load (offline, or gone after a deploy replaced it)
 * would otherwise reach the root and unmount the page, and the browser won’t
 * fetch a failed module again until the page reloads.
 *
 * 1. On a client navigation, the address bar already shows the page being
 *    loaded, so a reload fetches its prerendered HTML in full. Until then
 *    the module never resolves, so the navigation keeps the page it’s
 *    leaving.
 * 2. On a page’s first load, a reload would fail the same way, so the
 *    module renders a note in its place instead.
 */
function handleLoadError<P extends object>(
    error: unknown,
): Promise<{ default: ComponentType<P> }> {
    // the note doesn’t say why; the console should
    console.error(error);
    if (hasHydrated) {
        window.location.reload();
        return new Promise(() => undefined);
    }
    return Promise.resolve({ default: ModuleUnavailable });
}

function ModuleUnavailable() {
    return <p role="alert">This demo couldn’t load. Reload the page to try again.</p>;
}
