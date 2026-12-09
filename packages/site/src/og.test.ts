// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { render } from './entry-server.js';
import { getOGImages, SITE_URL } from './og.js';
import { getRoutePaths, NOT_FOUND_PATH } from './router.js';

async function getMeta(pathname: string) {
    const html = await render(pathname, { bootstrapModules: ['/entry.js'] });
    const meta: Record<string, string> = {};
    for (const [, content, key] of html.matchAll(
        /<meta content="([^"]*)" (?:property|name)="((?:og|twitter):[^"]+)"/g,
    )) {
        meta[key] = content;
    }
    return meta;
}

describe('link previews', () => {
    // a route whose image the build doesn’t draw would preview as a broken image
    it('points every page at an image the build draws', async () => {
        const images = new Map(
            getOGImages().map((image) => [`${SITE_URL}${image.path}`, image]),
        );
        for (const pathname of [...getRoutePaths(), NOT_FOUND_PATH]) {
            const meta = await getMeta(pathname);
            expect([...images.keys()], pathname).toContain(meta['og:image']);
            // the card’s text drawn as pixels: the alt has to say it
            const { alt } = images.get(meta['og:image'])!;
            expect(meta['og:image:alt'], pathname).toBe(alt);
            expect(meta['twitter:image:alt'], pathname).toBe(alt);
        }
    });

    it('describes a package page with its own image, title and URL', async () => {
        expect(await getMeta('/packages/dropdown/')).toMatchObject({
            'og:image': 'https://uikit.acusti.ca/og/dropdown.png',
            'og:image:alt': expect.stringMatching(/^@acusti\/dropdown: /),
            'og:title': '@acusti/dropdown · uikit',
            'og:url': 'https://uikit.acusti.ca/packages/dropdown/',
            'twitter:card': 'summary_large_image',
        });
    });

    it('gives the 404 page the home page’s image and no URL of its own', async () => {
        const meta = await getMeta(NOT_FOUND_PATH);
        expect(meta['og:image']).toBe('https://uikit.acusti.ca/og/home.png');
        expect(meta['og:url']).toBeUndefined();
    });
});
