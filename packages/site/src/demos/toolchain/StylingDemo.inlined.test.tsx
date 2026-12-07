// @vitest-environment happy-dom
// The demo in the browser after a production build, where a ?sheet carries
// no text: it reads the <style> the prerendered HTML holds for the sheet, and
// fetches the sheet only on a page whose HTML didn’t have one.
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as statsModule from './stats.js';
import type { SiteStats } from './stats.js';
import StylingDemo from './StylingDemo.js';

const HREF = 'src/demos/toolchain/sheet-demo.css';
const URL = '/assets/sheet-demo-abc.css';
const CSS_TEXT = '[data-sheet-demo] .card { color: red; }';

vi.mock('./sheet-demo.css?sheet', () => ({
    default: {
        href: 'src/demos/toolchain/sheet-demo.css',
        url: '/assets/sheet-demo-abc.css',
    },
}));

vi.mock('./stats.js', async (importOriginal) => ({
    ...(await importOriginal<typeof statsModule>()),
    useSiteStats: () => stats,
}));

let stats: null | SiteStats = null;

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(
    async () => new Response(`${CSS_TEXT}\n`),
);

beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
    cleanup();
    document.head.querySelectorAll('style[data-href]').forEach((style) => style.remove());
    fetchMock.mockClear();
    stats = null;
    vi.unstubAllGlobals();
});

describe('the styling demo, after a production build', () => {
    it('reads the sheet’s text from the prerendered <style>, without a fetch', async () => {
        const style = document.createElement('style');
        style.dataset.href = HREF;
        style.textContent = CSS_TEXT;
        document.head.append(style);
        await act(async () => {
            render(<StylingDemo />);
        });
        expect(document.body.textContent).toContain(CSS_TEXT);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('highlights the <style> <Style> inserted after a client-side navigation', async () => {
        // that one holds the .css file, which ends in a line break
        const style = document.createElement('style');
        style.dataset.href = HREF;
        style.textContent = `${CSS_TEXT}\n`;
        document.head.append(style);
        const tag = `<style data-precedence="sheet-demo" data-href="${HREF}">${CSS_TEXT}</style>`;
        stats = {
            compiler: {
                kit: { components: 0, hooks: 0 },
                site: { components: 0, hooks: 0 },
            },
            css: {
                highlighted: {
                    [HREF]: {
                        client: [],
                        html: [
                            [tag.slice(0, 6), 'tok-typeName'],
                            [tag.slice(6), ''],
                        ],
                        source: [],
                    },
                },
                sheets: [],
                sources: {},
            },
            javaScript: {
                bytes: 10,
                entryBytes: 10,
                files: [{ bytes: 10, url: '/a.js' }],
            },
            svg: [],
        };
        await act(async () => {
            render(<StylingDemo />);
        });
        expect(document.querySelector('.code-highlight .tok-typeName')?.textContent).toBe(
            '<style',
        );
        const field = screen.getByRole<HTMLTextAreaElement>('textbox', {
            name: 'Search the client’s JavaScript for',
        });
        expect(field.value).toBe(CSS_TEXT);
    });

    it('fetches the sheet when the page’s HTML didn’t have it', async () => {
        await act(async () => {
            render(<StylingDemo />);
        });
        expect(fetchMock).toHaveBeenCalledWith(URL);
        expect(document.body.textContent).toContain(CSS_TEXT);
    });

    it('starts the JavaScript search from the sheet’s text', async () => {
        const style = document.createElement('style');
        style.dataset.href = HREF;
        style.textContent = CSS_TEXT;
        document.head.append(style);
        stats = {
            compiler: {
                kit: { components: 0, hooks: 0 },
                site: { components: 0, hooks: 0 },
            },
            css: { highlighted: {}, sheets: [], sources: {} },
            javaScript: {
                bytes: 10,
                entryBytes: 10,
                files: [{ bytes: 10, url: '/a.js' }],
            },
            svg: [],
        };
        await act(async () => {
            render(<StylingDemo />);
        });
        const field = screen.getByRole<HTMLTextAreaElement>('textbox', {
            name: 'Search the client’s JavaScript for',
        });
        expect(field.value).toBe(CSS_TEXT);
    });
});
