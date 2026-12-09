// The pipeline for a visitor’s SVG, end to end except for the worker, which
// a test can’t start: it runs in this thread instead (inlineWorker.ts),
// with the real transform, and OXVG’s answers stubbed, of each kind;
// optimizer.test.ts runs the real worker against napi.
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createInlineWorker } from './inlineWorker.js';
import type { Variant } from './variants.js';
import type { buildVisitorSVG as BuildVisitorSVG, VisitorBuild } from './visitor.js';

const VARIANT: Variant = { dimensions: true, icon: false, optimize: false };
const SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path fill="currentColor" d="M0 0h10v10H0z"/></svg>';

const stubWorker = (optimize?: Parameters<typeof createInlineWorker>[0]) =>
    vi.stubGlobal('Worker', createInlineWorker(optimize));

// the pipeline, fresh for each test, so its worker is made from that test’s
// stub: the client keeps the one it started
let buildVisitorSVG: typeof BuildVisitorSVG;
beforeEach(async () => {
    stubWorker();
    vi.resetModules();
    ({ buildVisitorSVG } = await import('./visitor.js'));
});

afterEach(() => {
    vi.unstubAllGlobals();
});

function renderComponent(build: VisitorBuild) {
    if ('failure' in build || !build.evaluation.ok) {
        throw new Error('expected a component');
    }
    const Component = build.evaluation.Component as ComponentType<
        Record<string, unknown>
    >;
    return renderToStaticMarkup(createElement(Component, { color: 'red' }));
}

describe('buildVisitorSVG', () => {
    it('makes the module the plugin would, and a component that renders it', async () => {
        const build = await buildVisitorSVG({ name: 'pasted.svg', svg: SVG }, VARIANT);
        expect(build).toMatchObject({
            componentName: 'SvgPasted',
            hasDimensions: false,
            hasViewBox: true,
            optimized: null,
            renderedHeight: null,
            usesCurrentColor: true,
        });
        const code =
            'failure' in build ? '' : build.highlighted.map(([text]) => text).join('');
        expect(code).toContain('const SvgPasted = (props: SVGProps<SVGSVGElement>)');
        expect(renderComponent(build)).toBe(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" color="red"><path fill="currentColor" d="M0 0h10v10H0z"></path></svg>',
        );
    });

    it('names the component after an uploaded file', async () => {
        const build = await buildVisitorSVG(
            { name: 'arrow-left.svg', svg: SVG },
            VARIANT,
        );
        expect(build.componentName).toBe('SvgArrowLeft');
    });

    it('takes markup copied from a page’s inline <svg>, with no xmlns', async () => {
        const build = await buildVisitorSVG(
            { name: 'pasted.svg', svg: '<svg viewBox="0 0 1 1"><circle r="1"/></svg>' },
            VARIANT,
        );
        expect(renderComponent(build)).toContain('<circle r="1">');
    });

    it('says where malformed markup goes wrong, for each way it can', async () => {
        // empty, not markup, an unclosed tag, a mismatched one, and an
        // unclosed element after a quoted `>` the parser mustn’t end a tag at
        const cases = [
            '',
            'not an SVG',
            '<svg>\n  <path d="M0 0"',
            '<svg>\n<g></path></svg>',
            '<svg data-x="a>b"><g>\n</svg>',
        ];
        for (const svg of cases) {
            const build = await buildVisitorSVG({ name: 'pasted.svg', svg }, VARIANT);
            expect({
                svg,
                failure: 'failure' in build ? build.failure.stage : null,
            }).toEqual({
                failure: 'parse',
                svg,
            });
        }
        const build = await buildVisitorSVG(
            { name: 'pasted.svg', svg: '<svg>\n<g></path></svg>' },
            VARIANT,
        );
        expect('failure' in build && build.failure).toMatchObject({
            line: 2,
            stage: 'parse',
        });
        expect('failure' in build && build.failure.message).not.toMatch(/\(\d+:\d+\)$/);
    });

    it('says what’s wrong without the plugin’s prefix, which names the file', async () => {
        // an error with no position, from a file name with a colon in it,
        // which macOS allows
        const build = await buildVisitorSVG(
            { name: 'a: b.svg', svg: '<svg a{b}c="x"/>' },
            VARIANT,
        );
        expect('failure' in build && build.failure).toEqual({
            message: '"a{b}c" isn’t a valid attribute name',
            stage: 'parse',
        });
        const positioned = await buildVisitorSVG(
            { name: 'a: b.svg', svg: '<svg>\n<g></path></svg>' },
            VARIANT,
        );
        expect('failure' in positioned && positioned.failure.message).toBe(
            'expected </g> but found </path>',
        );
    });

    it('reads a quoted > and entities as the plugin does, without failing', async () => {
        // an unknown entity included: the plugin’s parser keeps it as text
        const build = await buildVisitorSVG(
            {
                name: 'pasted.svg',
                svg: '<svg data-x="a>b"><title>A &amp; B</title><text>&nope;</text></svg>',
            },
            VARIANT,
        );
        const markup = renderComponent(build);
        expect(markup).toContain('<title>A &amp; B</title>');
        expect(markup).toContain('<text>&amp;nope;</text>');
    });

    it('says whether dimensions and width do anything for the SVG', async () => {
        const sized = '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="64"/>';
        const build = await buildVisitorSVG({ name: 'pasted.svg', svg: sized }, VARIANT);
        expect(build).toMatchObject({
            hasDimensions: true,
            hasViewBox: false,
            renderedHeight: '64',
            usesCurrentColor: false,
        });
        const icon = await buildVisitorSVG(
            { name: 'pasted.svg', svg: SVG },
            { ...VARIANT, icon: true },
        );
        expect(icon).toMatchObject({ hasDimensions: true, renderedHeight: '1em' });
    });

    it('generates from what OXVG makes of the SVG, with optimize on', async () => {
        stubWorker(({ filePath, svg }) => ({
            optimized: svg.replace('<path', `<path id="${filePath}"`),
        }));
        const build = await buildVisitorSVG(
            { name: 'pasted.svg', svg: SVG },
            { ...VARIANT, optimize: true },
        );
        expect(build.optimized?.highlighted.map(([text]) => text).join('')).toContain(
            'id="pasted.svg"',
        );
        expect(renderComponent(build)).toContain('id="pasted.svg"');
    });

    it('says why there’s no module when OXVG rejects the SVG, crashes, or won’t load', async () => {
        for (const [answer, stage] of [
            [
                { error: 'vite-plugin-svg-react: failed to optimize pasted.svg: nope' },
                'optimize',
            ],
            [{ crashed: 'RuntimeError: unreachable' }, 'crashed'],
            [{ unavailable: 'TypeError: Failed to fetch' }, 'unavailable'],
            [{ failedToStart: 'Error: blocked by a CSP' }, 'failedToStart'],
        ] as const) {
            vi.resetModules();
            stubWorker(() => answer);
            const { buildVisitorSVG: build } = await import('./visitor.js');
            const result = await build(
                { name: 'pasted.svg', svg: SVG },
                { ...VARIANT, optimize: true },
            );
            expect('failure' in result && result.failure.stage).toBe(stage);
        }
    });

    it('says when the worker can’t start, whatever the options', async () => {
        vi.stubGlobal(
            'Worker',
            class {
                constructor() {
                    throw new Error('blocked by a CSP');
                }
            },
        );
        const build = await buildVisitorSVG({ name: 'pasted.svg', svg: SVG }, VARIANT);
        expect('failure' in build && build.failure).toEqual({
            message: 'Error: blocked by a CSP',
            stage: 'failedToStart',
        });
    });
});
