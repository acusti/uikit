// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SITE_BUILD_ID } from '../ids.js';
import SiteBuild from './SiteBuild.js';
import type * as stats from './stats.js';
import type { SiteStats } from './stats.js';

const STATS: SiteStats = {
    compiler: { kit: { components: 11, hooks: 2 }, site: { components: 34, hooks: 1 } },
    css: {
        sheets: [
            {
                bytes: 32_193,
                gzipBytes: 10_131,
                href: 'src/tokens.css',
                inJavaScript: false,
                url: '/assets/tokens.css',
            },
        ],
    },
    javaScript: { bytes: 403_800, entryBytes: 300_000 },
    svg: ['src/shapes/circle.svg', 'src/wordmark.svg'],
};

vi.mock('./stats.js', async (importOriginal) => ({
    ...(await importOriginal<typeof stats>()),
    useSiteStats: () => current,
}));

let current: SiteStats = STATS;

afterEach(() => {
    cleanup();
    current = STATS;
});

describe('how this site is built', () => {
    it('shows the build’s numbers', () => {
        render(<SiteBuild />);
        const text = document.body.textContent;
        expect(text).toContain('32.2 KB');
        expect(text).toContain('48');
        expect(text).toContain('1 hook in the site');
        expect(text).toContain('holds none of their text');
        expect(text).toContain(
            '300.0 KB that every page loads, 403.8 KB with what only some pages',
        );
        expect(text).toContain('wordmark.svg');
    });

    it('links each figure to the package page of the plugin behind it', () => {
        render(<SiteBuild />);
        const links = [...document.querySelectorAll('figcaption')].map((caption) =>
            [...caption.querySelectorAll('a')].map((link) => link.getAttribute('href')),
        );
        expect(links).toEqual([
            ['/packages/styling/'],
            ['/packages/vite-plugin-react-compiler/'],
            ['/packages/vite-plugin-svg-react/'],
        ]);
    });

    it('carries the id the styling demo links to', () => {
        render(<SiteBuild />);
        expect(document.getElementById(SITE_BUILD_ID)).not.toBeNull();
    });

    it('counts only the sheets whose text stayed out of the JavaScript', () => {
        const leaked = {
            ...STATS.css.sheets[0],
            bytes: 5000,
            gzipBytes: 1000,
            inJavaScript: true,
        };
        current = {
            ...STATS,
            css: { ...STATS.css, sheets: [...STATS.css.sheets, leaked] },
        };
        render(<SiteBuild />);
        const text = document.body.textContent;
        expect(text).toContain('32.2 KB');
        expect(text).toContain('in 1 sheet (');
        expect(text).toContain('holds the text of 1 other sheet.');
    });
});

describe('formatKB', () => {
    it('writes kilobytes, and megabytes from 1000 KB', async () => {
        const { formatKB } = await vi.importActual<typeof stats>('./stats.js');
        expect(formatKB(458_020)).toBe('458.0 KB');
        expect(formatKB(1_083_100)).toBe('1.1 MB');
    });
});
