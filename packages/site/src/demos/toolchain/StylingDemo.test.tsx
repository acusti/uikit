// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type * as stats from './stats.js';
import type { SiteStats } from './stats.js';
import { SITE_BUILD_ID } from './SiteBuild.js';
import StylingDemo from './StylingDemo.js';

const STATS: SiteStats = {
    compiler: { kit: { components: 0, hooks: 0 }, site: { components: 0, hooks: 0 } },
    css: {
        highlighted: {},
        sheets: [
            {
                bytes: 900,
                gzipBytes: 400,
                href: 'src/demos/toolchain/sheet-demo.css',
                inJavaScript: false,
                url: '/assets/sheet-demo-abc.css',
            },
        ],
        sources: {
            'src/demos/toolchain/sheet-demo.css':
                '[data-sheet-demo] .card { color: red; }',
        },
    },
    javaScript: { bytes: 400_000, entryBytes: 300_000, files: [] },
    svg: [],
};

vi.mock('./stats.js', async (importOriginal) => ({
    ...(await importOriginal<typeof stats>()),
    useSiteStats: () => current,
}));

let current: SiteStats = STATS;

afterEach(() => {
    cleanup();
    current = STATS;
    vi.unstubAllGlobals();
});

describe('the styling demo', () => {
    it('shows the sheet as written, in the HTML and in the client’s JavaScript', () => {
        render(<StylingDemo />);
        const text = document.body.textContent;
        expect(text).toContain('[data-sheet-demo] .card { color: red; }');
        expect(text).toContain(
            '<style data-precedence="sheet-demo" data-href="src/demos/toolchain/sheet-demo.css">',
        );
        expect(text).toContain('url: "/assets/sheet-demo-abc.css"');
        expect(text).toContain('the sheet’s text isn’t in it');
    });

    it('shows the build’s highlighting only for the text it highlighted', () => {
        const source = STATS.css.sources['src/demos/toolchain/sheet-demo.css'];
        current = {
            ...STATS,
            css: {
                ...STATS.css,
                highlighted: {
                    'src/demos/toolchain/sheet-demo.css': {
                        client: [['{ stale }', 'tok-string']],
                        html: [],
                        source: [
                            [source.slice(0, 19), ''],
                            [source.slice(19, 23), 'tok-className'],
                            [source.slice(23), ''],
                        ],
                    },
                },
            },
        };
        render(<StylingDemo />);
        const highlighted = document.querySelectorAll('.code-highlight .tok-className');
        expect([...highlighted].map((span) => span.textContent)).toEqual(['card']);
        // segments for other text than the cell shows are left out
        expect(document.querySelector('.tok-string')).toBeNull();
    });

    it('searches each JavaScript file for the sheet’s text, or any other', async () => {
        current = {
            ...STATS,
            javaScript: {
                ...STATS.javaScript,
                files: [
                    { bytes: 1000, url: '/assets/a.js' },
                    { bytes: 2000, url: '/assets/b.js' },
                ],
            },
        };
        const texts: Record<string, string> = {
            '/assets/a.js': 'const a = 1;',
            '/assets/b.js': 'import { RuntimeStyle } from "x";',
        };
        const fetchFile = vi.fn<(url: string) => Promise<Response>>(
            async (url) => new Response(texts[url]),
        );
        vi.stubGlobal('fetch', fetchFile);
        const user = userEvent.setup();
        render(<StylingDemo />);
        const button = screen.getByRole('button', { name: 'Search 2 files' });
        const field = screen.getByRole('textbox', {
            name: 'Search the client’s JavaScript for',
        });
        await user.clear(field);
        await user.type(field, '.card{{color:red}');
        await user.click(button);
        expect(
            await screen.findByText('Not in any of the 2 files (3.0 KB).'),
        ).toBeTruthy();
        expect(fetchFile).toHaveBeenCalledWith('/assets/a.js');
        expect(fetchFile).toHaveBeenCalledWith('/assets/b.js');

        await user.clear(field);
        await user.type(field, 'RuntimeStyle');
        await user.click(button);
        expect(await screen.findByText('Found in 1 of the 2 files.')).toBeTruthy();
        const rows = screen.getAllByRole('listitem').map((row) => row.textContent);
        expect(rows).toEqual(['a.js1.0 KBnot found', 'b.js2.0 KBfound']);
    });

    it('drops a search’s result once the field has changed since', async () => {
        current = {
            ...STATS,
            javaScript: {
                ...STATS.javaScript,
                files: [{ bytes: 1000, url: '/assets/a.js' }],
            },
        };
        let respond: (response: Response) => void = () => undefined;
        vi.stubGlobal(
            'fetch',
            vi.fn<() => Promise<Response>>(
                () =>
                    new Promise((resolve) => {
                        respond = resolve;
                    }),
            ),
        );
        const user = userEvent.setup();
        render(<StylingDemo />);
        const field = screen.getByRole('textbox', {
            name: 'Search the client’s JavaScript for',
        });
        await user.type(field, 'a');
        await user.click(screen.getByRole('button', { name: 'Search 1 files' }));
        expect(screen.getByRole('status').textContent).toBe('Searching…');
        // the visitor edits the field while the file is still on its way
        await user.type(field, 'b');
        await act(async () => respond(new Response('a')));
        expect(screen.getByRole('status').textContent).toBe('');
    });

    it('says when a file couldn’t be fetched', async () => {
        current = {
            ...STATS,
            javaScript: {
                ...STATS.javaScript,
                files: [{ bytes: 1000, url: '/assets/a.js' }],
            },
        };
        vi.stubGlobal(
            'fetch',
            vi.fn<() => Promise<Response>>(async () => new Response('', { status: 404 })),
        );
        const user = userEvent.setup();
        render(<StylingDemo />);
        await user.type(
            screen.getByRole('textbox', { name: 'Search the client’s JavaScript for' }),
            'a',
        );
        await user.click(screen.getByRole('button', { name: 'Search 1 files' }));
        expect(await screen.findByText(/couldn’t be fetched/)).toBeTruthy();
    });

    it('links to how this site is built by the id that demo carries', () => {
        render(<StylingDemo />);
        const link = screen.getByRole('link', { name: 'how this site is built' });
        expect(link.getAttribute('href')).toBe(`/#${SITE_BUILD_ID}`);
    });

    it('renders each edit through RuntimeStyle, scoped to that edit alone', async () => {
        render(<StylingDemo />);
        const field = screen.getByRole<HTMLTextAreaElement>('textbox', {
            name: 'Edit the sheet',
        });
        const edit = async (value: string) => {
            await act(async () => {
                fireEvent.change(field, { target: { value } });
            });
            const wrapper = document.querySelector('[data-sheet-demo-edit]')!;
            const href = wrapper.getAttribute('data-sheet-demo-edit')!;
            return { href, wrapper };
        };
        const first = await edit('[data-sheet-demo] .card { color: blue; }');
        expect(document.body.textContent).toContain(
            `<RuntimeStyle href="${first.href}">`,
        );
        const styles = () =>
            [...document.querySelectorAll('style')].map((style) => style.textContent);
        expect(styles()).toContain(
            `[data-sheet-demo-edit="${first.href}"] .card { color: blue; }`,
        );
        // a later edit gets its own scope, so the earlier sheet no longer applies
        const second = await edit('[data-sheet-demo] .card { }');
        expect(second.href).not.toBe(first.href);
        expect(second.wrapper.matches(`[data-sheet-demo-edit="${first.href}"]`)).toBe(
            false,
        );

        fireEvent.click(screen.getByRole('button', { name: 'Back to the sheet' }));
        expect(document.querySelector('[data-sheet-demo-edit]')).toBeNull();
        expect(document.querySelector('[data-sheet-demo]')).not.toBeNull();
        expect(field.value).toBe(STATS.css.sources['src/demos/toolchain/sheet-demo.css']);
    });
});
