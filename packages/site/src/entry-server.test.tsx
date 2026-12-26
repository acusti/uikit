// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { isCounterscaleEnabled } from './App.js';
import { demos } from './demos/index.js';
import { render } from './entry-server.js';
import { playgroundByPackage } from './playground/packages.js';
import { usageBySlug } from './usage/index.js';

// a URL for each lazy module the site has, standing in for its chunk
const modulePreloads = Object.fromEntries(
    [
        ...demos.map((demo) => demo.Component.path),
        ...[...Object.values(playgroundByPackage), ...Object.values(usageBySlug)]
            .filter((lazy) => lazy != null)
            .map((lazy) => lazy.path),
    ].map((path) => [path, [`/chunks/${path}.js`]]),
);

async function getPreloads(pathname: string) {
    const html = await render(pathname, {
        bootstrapModules: ['/entry.js'],
        modulePreloads,
    });
    return [...html.matchAll(/<link rel="modulepreload" href="\/chunks\/([^"]+)\.js"/g)]
        .map((match) => match[1])
        .toSorted();
}

describe('render', () => {
    // each page preloads the chunks of what it renders, so hydration finds
    // them loaded or loading, and no others
    it('preloads the chunks of the demos, Playgrounds and Usage a page shows', async () => {
        expect(await getPreloads('/packages/dropdown/')).toEqual([
            'src/demos/interface/DropdownScenario.tsx',
            'src/playground/pages/DropdownPlayground.tsx',
            'virtual:package-usage/dropdown',
        ]);
        expect(await getPreloads('/packages/parsing/')).toEqual([
            'src/demos/parsing/BreakThisJSON.tsx',
            'src/demos/parsing/ParsingStream.tsx',
            'virtual:package-usage/parsing',
        ]);
    });

    it('renders the Usage section with jump link, code, disclosures and README API link', async () => {
        const html = await render('/packages/dropdown/', {
            bootstrapModules: ['/entry.js'],
            modulePreloads,
        });
        expect(html).toContain('href="#usage"');
        expect(html).toContain('id="usage"');
        expect(html).toContain('class="code-highlight usage-code"');
        expect(html).toContain('<details class="usage-key-item">');
        expect(html).toContain(
            'href="https://github.com/acusti/uikit/tree/main/packages/dropdown#api-reference"',
        );
    });

    it('renders themed minzip badges for front-end packages and omits them on Vite-only plugins', async () => {
        const dropdownHTML = await render('/packages/dropdown/', {
            bootstrapModules: ['/entry.js'],
            modulePreloads,
        });
        expect(dropdownHTML).toContain(
            'href="https://bundlebadge.acusti.ca/package/@acusti/dropdown"',
        );
        expect(dropdownHTML).toContain(
            'src="https://bundlebadge.acusti.ca/minzip/@acusti/dropdown?style=bauhaus&amp;color=magenta"',
        );

        const pluginHTML = await render('/packages/vite-plugin-svg-react/', {
            bootstrapModules: ['/entry.js'],
            modulePreloads,
        });
        expect(pluginHTML).not.toContain('bundlebadge.acusti.ca');
    });

    it('preloads the home page’s featured demos', async () => {
        expect(await getPreloads('/')).toEqual([
            'src/demos/interface/DropdownScenario.tsx',
            'src/demos/parsing/ParsingStream.tsx',
            'src/demos/toolchain/SiteBuild.tsx',
        ]);
    });

    it('fails a page whose lazy module has no chunk in the build', async () => {
        await expect(
            render('/packages/parsing/', {
                bootstrapModules: ['/entry.js'],
                modulePreloads: {},
            }),
        ).rejects.toThrow(
            /no chunk for src\/demos\/parsing\/(?:ParsingStream|BreakThisJSON)\.tsx/,
        );
    });

    it('preloads nothing for a page without demos', async () => {
        expect(await getPreloads('/404')).toEqual([]);
    });

    it('enables Counterscale only in production on the canonical origin', async () => {
        expect(isCounterscaleEnabled(true, 'https://uikit.acusti.ca')).toBe(true);
        expect(isCounterscaleEnabled(false, 'https://uikit.acusti.ca')).toBe(false);
        expect(
            isCounterscaleEnabled(true, 'https://deploy-preview-681--uikit.netlify.app'),
        ).toBe(false);

        const html = await render('/', {
            bootstrapModules: ['/entry.js'],
            modulePreloads,
        });
        expect(html).not.toContain('counterscale-script');
    });
});
