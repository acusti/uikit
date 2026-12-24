// The site’s whole router: three kinds of page, matched by pathname. Every
// path getRoutePaths returns is prerendered to its own HTML file, and on the
// client, useRoutedPathname turns same-site navigations into React
// transitions through the Navigation API. Browsers without it load each
// prerendered page in full, which works the same, only slower.
import { startTransition, useEffect, useRef, useState } from 'react';

import { getPackage, type Package, packages } from './catalog.js';

export type Route =
    | { kind: 'home' }
    | { kind: 'not-found' }
    | { kind: 'package'; package: Package }
    | { kind: 'stage' };

/** a path no route matches, prerendered as the 404 page */
export const NOT_FOUND_PATH = '/404';

/**
 * The Stage isn’t part of the first release. While this is false, /stage/
 * isn’t prerendered or routed and the rail leaves it out; turning it on
 * brings back all three.
 */
export const IS_STAGE_ENABLED = false;

export const STAGE_PATH = '/stage/';

export const STORYBOOK_PATH = '/storybook/';

export function getPackagePath(item: Package) {
    return `/packages/${item.slug}/`;
}

/** the docs page Storybook gives a title, e.g. UIKit/Controls/Dropdown */
export function getStorybookDocsPath(title: string) {
    const id = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    return `${STORYBOOK_PATH}?path=/docs/${id}--docs`;
}

/** every path to prerender, each with a trailing slash */
export function getRoutePaths(): Array<string> {
    return [
        '/',
        ...(IS_STAGE_ENABLED ? [STAGE_PATH] : []),
        ...packages.map(getPackagePath),
    ];
}

export function matchRoute(pathname: string): Route {
    const segments = pathname.split('/').filter(Boolean);
    if (segments.length === 0) return { kind: 'home' };
    if (IS_STAGE_ENABLED && segments.length === 1 && segments[0] === 'stage') {
        return { kind: 'stage' };
    }
    if (segments.length === 2 && segments[0] === 'packages') {
        const item = getPackage(segments[1]);
        if (item != null) return { kind: 'package', package: item };
    }
    return { kind: 'not-found' };
}

/** the id of the page’s <main>, which takes focus after a client navigation */
export const MAIN_ID = 'main';

/** what decides whether a navigation can render here: a NavigateEvent’s fields */
export type NavigationIntent = {
    canIntercept: boolean;
    currentURL: string;
    destinationURL: string;
    hashChange: boolean;
    hasDownloadRequest: boolean;
    hasFormData: boolean;
    /** a fragment, a pushState or replaceState, or a traversal between them */
    isSameDocument: boolean;
    navigationType: NavigationType;
};

/**
 * The pathname to render for a navigation, or null to leave it to the
 * browser: a reload, a form post, a download, a fragment, another origin,
 * or a push to a path with no route (such as /storybook/, which must load
 * in full). A traversal (back or forward) within the document can only
 * land on an entry this app rendered, so it always renders, a 404 included.
 */
export function getInterceptedPathname(intent: NavigationIntent): string | null {
    if (
        !intent.canIntercept ||
        intent.hashChange ||
        intent.hasDownloadRequest ||
        intent.hasFormData ||
        intent.navigationType === 'reload'
    ) {
        return null;
    }
    const currentURL = new URL(intent.currentURL);
    const url = new URL(intent.destinationURL);
    if (url.origin !== currentURL.origin) return null;
    // a pushState or replaceState of only the fragment, which hashChange
    // leaves out: intercepted, it would scroll the page to the top
    if (
        intent.isSameDocument &&
        url.pathname === currentURL.pathname &&
        url.search === currentURL.search
    ) {
        return null;
    }
    if (
        intent.navigationType !== 'traverse' &&
        matchRoute(url.pathname).kind === 'not-found'
    ) {
        return null;
    }
    return url.pathname;
}

/**
 * The pathname to render: the one the page loaded with, then the
 * destination of each same-site navigation the Navigation API lets us
 * intercept. The navigation settles once React has committed the new page,
 * so the browser restores scroll after it is on screen, and focus moves to
 * the new page’s <main>, as a full page load would move a screen reader.
 */
export function useRoutedPathname(initialPathname: string) {
    // a new object for every navigation, so the effect below runs on each
    // commit, even one that lands back on the pathname already shown
    const [location, setLocation] = useState({ pathname: initialPathname });
    // the pathname the latest navigation asked for, which may not have
    // committed yet
    const targetRef = useRef(initialPathname);
    const pendingRef = useRef<{ isTraversal: boolean; settle: () => void } | null>(null);

    useEffect(() => {
        // a transition can commit a navigation that has since been superseded
        if (location.pathname !== targetRef.current) return;
        // nothing to settle on the first render, or on a no-op navigation
        const pending = pendingRef.current;
        if (pending == null) return;
        document.getElementById(MAIN_ID)?.focus({ preventScroll: true });
        pending.settle();
        pendingRef.current = null;
        // Navigation API intercepts don’t fire popstate or call pushState, so
        // analytics scripts (Counterscale) miss push/replace transitions without
        // this; traversals already fire popstate natively
        if (pending.isTraversal) return;
        window.dispatchEvent(new PopStateEvent('popstate'));
    }, [location]);

    useEffect(() => {
        const { navigation } = window;
        // oxlint-disable-next-line typescript/no-unnecessary-condition -- not every browser has it yet
        if (navigation == null) return;

        const handleNavigate = (event: NavigateEvent) => {
            const pathname = getInterceptedPathname({
                canIntercept: event.canIntercept,
                currentURL: window.location.href,
                destinationURL: event.destination.url,
                hashChange: event.hashChange,
                hasDownloadRequest: event.downloadRequest != null,
                hasFormData: event.formData != null,
                isSameDocument: event.destination.sameDocument,
                navigationType: event.navigationType,
            });
            if (pathname == null) return;

            event.intercept({
                // focus goes to the new page’s <main> once it commits
                focusReset: 'manual',
                handler: () =>
                    new Promise<void>((resolve) => {
                        if (pathname === targetRef.current) {
                            resolve();
                            return;
                        }
                        targetRef.current = pathname;
                        pendingRef.current?.settle();
                        pendingRef.current = {
                            isTraversal: event.navigationType === 'traverse',
                            settle: resolve,
                        };
                        startTransition(() => setLocation({ pathname }));
                    }),
            });
        };

        navigation.addEventListener('navigate', handleNavigate);
        return () => navigation.removeEventListener('navigate', handleNavigate);
    }, []);

    return location.pathname;
}
