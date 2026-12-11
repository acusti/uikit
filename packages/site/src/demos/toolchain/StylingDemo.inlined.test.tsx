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

const fetchMock = vi.fn<(url: string) => Promise<Response>>(async (url) => {
    if (url === mockDemoSheet.url) return new Response(`${DEMO_CSS}\n`);
    if (url === mockLazySheet.url) return new Response(`${LAZY_CSS}\n`);
    return new Response('', { status: 404 });
});

beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
    cleanup();
    fetchMock.mockClear();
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
    fireEvent.click(within(row).getByRole('button', { name: 'Show CSS' }));
}

describe('the styling demo, after a production build', () => {
    it('adopts sheet-demo.css from the prerendered <style> without fetching either sheet', async () => {
        mockDemoSheet.href = 'test/adopted-demo.css';
        mockDemoSheet.url = '/assets/adopted-demo.css';
        mockLazySheet.href = 'test/adopted-lazy.css';
        mockLazySheet.url = '/assets/adopted-lazy.css';
        appendPrerenderedStyle(mockDemoSheet.href, DEMO_CSS);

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
        expandRow(mockDemoSheet.href);
        expect(document.body.textContent).toContain(DEMO_CSS);
    });

    it('fetches sheet-demo.css when the page’s HTML didn’t have it', async () => {
        mockDemoSheet.href = 'test/nav-demo.css';
        mockDemoSheet.url = '/assets/nav-demo.css';
        mockLazySheet.href = 'test/nav-lazy.css';
        mockLazySheet.url = '/assets/nav-lazy.css';

        await act(async () => {
            render(<StylingDemo />);
        });
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(fetchMock).toHaveBeenCalledWith(mockDemoSheet.url);
        expect(document.body.textContent).toContain('Fetched on navigation');
        expect(screen.getByText('fetched on nav')).toBeTruthy();
        expandRow(mockDemoSheet.href);
        expect(document.body.textContent).toContain(DEMO_CSS);
    });

    it('fetches sheet-lazy.css once on first mount and never again on more instances or remount', async () => {
        mockDemoSheet.href = 'test/lazy-run-demo.css';
        mockDemoSheet.url = '/assets/lazy-run-demo.css';
        mockLazySheet.href = 'test/lazy-run-lazy.css';
        mockLazySheet.url = '/assets/lazy-run-lazy.css';
        appendPrerenderedStyle(mockDemoSheet.href, DEMO_CSS);

        await act(async () => {
            render(<StylingDemo />);
        });
        expect(fetchMock).not.toHaveBeenCalled();

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Mount component' }));
        });
        expect(screen.getByText('#1')).toBeTruthy();
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(fetchMock).toHaveBeenCalledWith(mockLazySheet.url);
        expect(screen.getByText('fetched on mount')).toBeTruthy();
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
});
