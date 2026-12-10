// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { packages } from './catalog.js';
import {
    getInterceptedPathname,
    getRoutePaths,
    getStorybookDocsPath,
    IS_STAGE_ENABLED,
    matchRoute,
    type NavigationIntent,
    STAGE_PATH,
    useRoutedPathname,
} from './router.js';

const ORIGIN = 'https://uikit.acusti.ca';

function intent(overrides: Partial<NavigationIntent>): NavigationIntent {
    return {
        canIntercept: true,
        destinationURL: `${ORIGIN}/`,
        hasDownloadRequest: false,
        hasFormData: false,
        hashChange: false,
        navigationType: 'push',
        origin: ORIGIN,
        ...overrides,
    };
}

describe('router', () => {
    it('prerenders the home page and every package page', () => {
        const paths = getRoutePaths();
        expect(paths).toContain('/');
        for (const item of packages) {
            expect(paths).toContain(`/packages/${item.slug}/`);
        }
    });

    it('matches a package page with or without its trailing slash', () => {
        expect(matchRoute('/packages/dropdown/')).toMatchObject({
            kind: 'package',
            package: { slug: 'dropdown' },
        });
        expect(matchRoute('/packages/dropdown')).toMatchObject({ kind: 'package' });
        expect(matchRoute('/packages/post/')).toEqual({ kind: 'not-found' });
    });

    it('routes and prerenders the Stage only while it is enabled', () => {
        expect(getRoutePaths().includes(STAGE_PATH)).toBe(IS_STAGE_ENABLED);
        expect(matchRoute(STAGE_PATH).kind).toBe(
            IS_STAGE_ENABLED ? 'stage' : 'not-found',
        );
    });

    it('renders a push or replace to a route here', () => {
        const destinationURL = `${ORIGIN}/packages/dropdown/`;
        expect(getInterceptedPathname(intent({ destinationURL }))).toBe(
            '/packages/dropdown/',
        );
        expect(
            getInterceptedPathname(intent({ destinationURL, navigationType: 'replace' })),
        ).toBe('/packages/dropdown/');
    });

    it('leaves reloads to the browser, so a reload (Vite’s included) loads the page', () => {
        expect(getInterceptedPathname(intent({ navigationType: 'reload' }))).toBeNull();
    });

    it('leaves a push to a path with no route, such as Storybook, to load in full', () => {
        for (const path of ['/storybook/', '/nope/']) {
            expect(
                getInterceptedPathname(intent({ destinationURL: `${ORIGIN}${path}` })),
            ).toBeNull();
        }
    });

    it('renders a traversal to any entry, a 404 included', () => {
        expect(
            getInterceptedPathname(
                intent({ destinationURL: `${ORIGIN}/nope/`, navigationType: 'traverse' }),
            ),
        ).toBe('/nope/');
    });

    it('leaves fragments, forms, downloads, other origins and the uninterceptable alone', () => {
        expect(getInterceptedPathname(intent({ hashChange: true }))).toBeNull();
        expect(getInterceptedPathname(intent({ hasFormData: true }))).toBeNull();
        expect(getInterceptedPathname(intent({ hasDownloadRequest: true }))).toBeNull();
        expect(getInterceptedPathname(intent({ canIntercept: false }))).toBeNull();
        expect(
            getInterceptedPathname(intent({ destinationURL: 'https://example.com/' })),
        ).toBeNull();
    });

    it('links a Storybook title to its docs page', () => {
        expect(getStorybookDocsPath('UIKit/Controls/DatePicker/DatePicker')).toBe(
            '/storybook/?path=/docs/uikit-controls-datepicker-datepicker--docs',
        );
        expect(getStorybookDocsPath('UIKit/Hooks/useKeyboardEvents')).toBe(
            '/storybook/?path=/docs/uikit-hooks-usekeyboardevents--docs',
        );
    });
});

describe('useRoutedPathname', () => {
    afterEach(() => {
        cleanup();
        vi.restoreAllMocks();
    });

    function setup() {
        const navigation = new EventTarget();
        vi.stubGlobal('navigation', navigation);
        let latest = '';
        function Probe() {
            latest = useRoutedPathname('/');
            return null;
        }
        render(createElement(Probe));

        async function navigate(path: string, navigationType: NavigationType = 'push') {
            let handler: (() => Promise<void>) | undefined;
            const event = Object.assign(new Event('navigate'), {
                canIntercept: true,
                destination: { url: `${window.location.origin}${path}` },
                downloadRequest: null,
                formData: null,
                hashChange: false,
                intercept(options: { handler: () => Promise<void> }) {
                    handler = options.handler;
                },
                navigationType,
            });
            await act(async () => {
                navigation.dispatchEvent(event);
            });
            await handler?.();
        }

        return { getPathname: () => latest, navigate };
    }

    it('dispatches popstate after push and replace navigations, but not traversals', async () => {
        const { getPathname, navigate } = setup();
        const onPopState = vi.fn<() => void>();
        window.addEventListener('popstate', onPopState);

        await navigate('/packages/dropdown/', 'push');
        expect(getPathname()).toBe('/packages/dropdown/');
        expect(onPopState).toHaveBeenCalledTimes(1);

        await navigate('/packages/parsing/', 'replace');
        expect(getPathname()).toBe('/packages/parsing/');
        expect(onPopState).toHaveBeenCalledTimes(2);

        await navigate('/packages/dropdown/', 'traverse');
        expect(getPathname()).toBe('/packages/dropdown/');
        expect(onPopState).toHaveBeenCalledTimes(2);

        window.removeEventListener('popstate', onPopState);
    });
});
