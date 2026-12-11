// @vitest-environment happy-dom
// The demo in the browser after a production build, where every ?sheet carries
// { href, url } with no CSS text: sheet-demo.css is adopted from the
// prerendered <style> (or fetched on a client navigation), and sheet-lazy.css
// is fetched only when the user mounts its component.
//
// React never removes a hoisted <style> and Style caches fetches by URL, so
// each test gives its mocked sheets distinct hrefs and URLs.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import StylingDemo from './StylingDemo.js';

const DEMO_CSS = '[data-sheet-demo] .card { color: red; }';
const LAZY_CSS = '[data-sheet-lazy] .stamp { color: blue; }';

const { mockDemoSheet, mockLazySheet } = vi.hoisted(() => ({
    mockDemoSheet: {
        href: 'src/demos/toolchain/sheet-demo.css',
        url: '/assets/sheet-demo-1.css',
    },
    mockLazySheet: {
        href: 'src/demos/toolchain/sheet-lazy.css',
        url: '/assets/sheet-lazy-1.css',
    },
}));

vi.mock('./sheet-demo.css?sheet', () => ({ default: mockDemoSheet }));
vi.mock('./sheet-lazy.css?sheet', () => ({ default: mockLazySheet }));

const fetchMock = vi.fn<(url: string) => Promise<Response>>();

beforeEach(() => {
    fetchMock.mockImplementation(async (url) => {
        if (url === mockDemoSheet.url) return new Response(`${DEMO_CSS}\n`);
        if (url === mockLazySheet.url) return new Response(`${LAZY_CSS}\n`);
        return new Response('', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
    cleanup();
    fetchMock.mockReset();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

function appendPrerenderedStyle(href: string, css: string) {
    const style = document.createElement('style');
    style.dataset.precedence = 'sheet-demo';
    style.dataset.href = href;
    style.textContent = css;
    document.head.append(style);
}

function expandRow(href: string) {
    const row = screen.getByText(href).closest('li')!;
    fireEvent.click(within(row).getByRole('button', { name: `Show CSS for ${href}` }));
}

describe('the styling demo, after a production build', () => {
    it('adopts a folded prerendered <style> without fetching either sheet and hides CSS until expanded', async () => {
        mockDemoSheet.href = 'test/adopted-demo.css';
        mockDemoSheet.url = '/assets/adopted-demo.css';
        mockLazySheet.href = 'test/adopted-lazy.css';
        mockLazySheet.url = '/assets/adopted-lazy.css';
        // SSR folds multiple sheets of the same precedence into one space-separated data-href
        const foldedHref = `src/other.css ${mockDemoSheet.href}`;
        appendPrerenderedStyle(foldedHref, DEMO_CSS);

        await act(async () => {
            render(<StylingDemo />);
        });
        expect(fetchMock).not.toHaveBeenCalled();
        expect(document.body.textContent).toContain('Adopted from HTML · 0 fetches');
        expect(screen.getByText('adopted from HTML')).toBeTruthy();
        expect(document.body.textContent).toContain('not fetched yet');
        expect(
            screen
                .getAllByRole('link', { name: 'adopted-demo.css' })
                .every((link) => link.getAttribute('href') === mockDemoSheet.url),
        ).toBe(true);

        expect(document.body.textContent).not.toContain(DEMO_CSS);
        expandRow(foldedHref);
        expect(document.body.textContent).toContain(DEMO_CSS);
    });

    it('reports fetching while suspended, formats resource timing, and remembers navigation on revisit', async () => {
        mockDemoSheet.href = 'test/nav-demo.css';
        mockDemoSheet.url = '/assets/nav-demo.css';
        mockLazySheet.href = 'test/nav-lazy.css';
        mockLazySheet.url = '/assets/nav-lazy.css';

        let resolveDemo!: (response: Response) => void;
        fetchMock.mockImplementationOnce(
            () =>
                new Promise<Response>((resolve) => {
                    resolveDemo = resolve;
                }),
        );

        let resourceEntries: Array<Partial<PerformanceResourceTiming>> = [];
        const getEntriesByName = vi
            .spyOn(performance, 'getEntriesByName')
            .mockImplementation((_name, type) =>
                type === 'resource' ? (resourceEntries as Array<PerformanceEntry>) : [],
            );

        let view!: ReturnType<typeof render>;
        await act(async () => {
            view = render(<StylingDemo />);
        });
        // while suspended on client navigation, status does not prematurely claim fetched
        expect(document.body.textContent).toContain('Loading sheet…');
        expect(document.body.textContent).toContain('Fetching on navigation…');
        expect(document.body.textContent).not.toContain('Adopted from HTML');

        resourceEntries = [{ duration: 0.3, encodedBodySize: 572 }];
        await act(async () => {
            resolveDemo(new Response(`${DEMO_CSS}\n`));
        });

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(fetchMock).toHaveBeenCalledWith(mockDemoSheet.url);
        expect(getEntriesByName).toHaveBeenCalledWith(
            new URL(mockDemoSheet.url, window.location.href).href,
            'resource',
        );
        // sub-1ms duration formats as "< 1 ms" rather than "0 ms"
        expect(document.body.textContent).toContain(
            'Fetched on navigation (572 B, < 1\u00A0ms)',
        );
        expect(screen.getByText('fetched on nav')).toBeTruthy();
        expect(document.body.textContent).not.toContain(DEMO_CSS);
        expandRow(mockDemoSheet.href);
        expect(document.body.textContent).toContain(DEMO_CSS);

        // revisiting the page after client navigation still reports fetched even
        // if the resource timing buffer has been cleared
        resourceEntries = [];
        view.unmount();
        await act(async () => {
            render(<StylingDemo />);
        });
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(document.body.textContent).toContain('Fetched on navigation');
        expect(document.body.textContent).not.toContain('Adopted from HTML');
    });

    it('reports pending state, then fetches sheet-lazy.css once and deduplicates across instances and remount', async () => {
        mockDemoSheet.href = 'test/lazy-run-demo.css';
        mockDemoSheet.url = '/assets/lazy-run-demo.css';
        mockLazySheet.href = 'test/lazy-run-lazy.css';
        mockLazySheet.url = '/assets/lazy-run-lazy.css';
        appendPrerenderedStyle(mockDemoSheet.href, DEMO_CSS);

        let resolveLazy!: (response: Response) => void;
        fetchMock.mockImplementationOnce(
            () =>
                new Promise<Response>((resolve) => {
                    resolveLazy = resolve;
                }),
        );
        vi.spyOn(performance, 'getEntriesByName').mockImplementation((name, type) =>
            type === 'resource' && name.endsWith(mockLazySheet.url)
                ? ([
                      { duration: 12.4, encodedBodySize: 544 },
                  ] as unknown as Array<PerformanceEntry>)
                : [],
        );

        await act(async () => {
            render(<StylingDemo />);
        });
        expect(fetchMock).not.toHaveBeenCalled();

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Mount component' }));
        });
        expect(document.body.textContent).toContain('Fetching sheet…');
        expect(document.body.textContent).toContain(
            '1 mounted · 0 <style> in <head> · fetching…',
        );
        expect(document.body.textContent).not.toContain('not fetched yet');

        await act(async () => {
            resolveLazy(new Response(`${LAZY_CSS}\n`));
        });

        expect(screen.getByText('#1')).toBeTruthy();
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(fetchMock).toHaveBeenCalledWith(mockLazySheet.url);
        expect(screen.getByText('fetched on mount')).toBeTruthy();
        expect(document.body.textContent).toContain(
            '1 mounted · 1 <style> in <head> · fetched once (544 B, 12\u00A0ms)',
        );
        expect(document.body.textContent).not.toContain(LAZY_CSS);
        expandRow(mockLazySheet.href);
        expect(document.body.textContent).toContain(LAZY_CSS);
        expect(
            document.head.querySelectorAll(`style[data-href="${mockLazySheet.href}"]`)
                .length,
        ).toBe(1);

        // mounting a second instance reuses the hoisted <style> with zero fetches
        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Mount another' }));
        });
        expect(screen.getByText('#2')).toBeTruthy();
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(
            document.head.querySelectorAll(`style[data-href="${mockLazySheet.href}"]`)
                .length,
        ).toBe(1);
        expect(document.body.textContent).toContain(
            '2 mounted · 1 <style> in <head> · fetched once',
        );

        // unmounting and mounting again also needs zero fetches
        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Unmount all' }));
        });
        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Mount component' }));
        });
        expect(screen.getByText('#1')).toBeTruthy();
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('surfaces fetch failures for both the initial and lazy sheets without retrying', async () => {
        mockDemoSheet.href = 'test/fail-demo.css';
        mockDemoSheet.url = '/assets/fail-demo.css';
        mockLazySheet.href = 'test/fail-lazy.css';
        mockLazySheet.url = '/assets/fail-lazy.css';
        fetchMock.mockImplementation(async () => new Response('', { status: 404 }));

        let view!: ReturnType<typeof render>;
        await act(async () => {
            view = render(<StylingDemo />);
        });
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(document.body.textContent).toContain('Fetch failed');
        expect(document.body.textContent).not.toContain('Fetched on navigation');

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Mount component' }));
        });
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(document.body.textContent).toContain(
            '1 mounted · 0 <style> in <head> · fetch failed',
        );
        expect(document.body.textContent).toContain('The .css file couldn’t be loaded.');

        // mounting another instance does not retry the failed lazy fetch
        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Mount another' }));
        });
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(document.body.textContent).toContain(
            '2 mounted · 0 <style> in <head> · fetch failed',
        );

        // revisiting the page preserves both failed states without retrying either fetch
        view.unmount();
        await act(async () => {
            render(<StylingDemo />);
        });
        expect(document.body.textContent).toContain('Fetch failed');
        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Mount component' }));
        });
        expect(document.body.textContent).toContain(
            '1 mounted · 0 <style> in <head> · fetch failed',
        );
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });
});
