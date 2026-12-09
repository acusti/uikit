// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import examples from 'virtual:svg-react-examples';

import { createRegistry, validateProps } from '../../playground/registry.js';
import { createInlineWorker } from '../../svg/inlineWorker.js';
import { getVariantKey, VARIANTS } from '../../svg/variants.js';
import SvgReactDemo, { createEntry } from './SvgReactDemo.js';

afterEach(cleanup);

const getImage = () => screen.getByRole('img', { name: 'Example' });

describe('the SVG playground', () => {
    it('builds every example in every variant, with a valid Playground entry', () => {
        expect(examples.map(({ name }) => name)).toEqual([
            'triangle.svg',
            'badge.svg',
            'illustrator.svg',
            'stamp.svg',
        ]);
        for (const example of examples) {
            for (const variant of VARIANTS) {
                const entry = createEntry(
                    example,
                    example.variants[getVariantKey(variant)]!,
                );
                expect(validateProps(entry, entry.example)).toEqual([]);
                expect(() => createRegistry([entry])).not.toThrow();
            }
        }
    });

    it('renders the component the plugin builds with the options picked', () => {
        render(<SvgReactDemo />);
        fireEvent.click(screen.getByRole('button', { name: 'stamp.svg' }));
        expect(getImage().getAttribute('height')).toBe('64');
        // turning dimensions off removes the root’s width and height, so
        // only the Playground’s width is left
        fireEvent.click(screen.getByRole('checkbox', { name: /svg\.dimensions/ }));
        expect(getImage().hasAttribute('height')).toBe(false);
        expect(getImage().getAttribute('width')).toBe('8rem');
    });

    it('optimizes only with optimize on, prefixing the ids it minifies', () => {
        render(<SvgReactDemo />);
        fireEvent.click(screen.getByRole('button', { name: 'badge.svg' }));
        const getGradientId = () =>
            getImage().querySelector('linearGradient')?.getAttribute('id');
        expect(getGradientId()).toMatch(/^badge-[\da-f]{4}_[a-z]$/);
        expect(screen.getByText(/^Optimized · \d+ bytes, \d+% smaller$/)).toBeTruthy();

        fireEvent.click(screen.getByRole('checkbox', { name: /^optimize/ }));
        expect(getGradientId()).toBe('badge-fill');
        expect(screen.getByText(/optimize is off/)).toBeTruthy();
    });

    it('shows each pane for the example picked', () => {
        render(<SvgReactDemo />);
        fireEvent.click(screen.getByRole('button', { name: 'illustrator.svg' }));
        const pane = (name: RegExp) => screen.getByRole('generic', { name }).textContent;
        expect(pane(/^illustrator\.svg · \d+ bytes$/)).toContain('Adobe Illustrator');
        expect(pane(/^Optimized/)).not.toContain('Adobe Illustrator');
        expect(pane(/^illustrator\.svg\?react$/)).toContain(
            'export default SvgIllustrator',
        );
        // and the Playground’s code imports it by that name
        expect(document.body.textContent).toContain(
            "import SvgIllustrator from './illustrator.svg?react'",
        );
    });

    it('says width pads rather than scales once the component sets a height', () => {
        render(<SvgReactDemo />);
        const text = () => document.body.textContent;
        expect(getImage().hasAttribute('height')).toBe(false);
        expect(text()).toContain('This SVG has a viewBox, so width scales it.');
        // icon sizes the root 1em square, so the Playground’s width only
        // widens the box around a drawing that stays 1em tall
        fireEvent.click(screen.getByRole('checkbox', { name: /svg\.icon/ }));
        expect(getImage().getAttribute('height')).toBe('1em');
        expect(text()).toContain(
            'The component sets height="1em", so width pads or crops the drawing instead of scaling it.',
        );
        // the same for an SVG with its own height, as long as dimensions keeps it
        fireEvent.click(screen.getByRole('checkbox', { name: /svg\.icon/ }));
        fireEvent.click(screen.getByRole('button', { name: 'illustrator.svg' }));
        // OXVG drops the px
        expect(text()).toContain('The component sets height="96"');
        fireEvent.click(screen.getByRole('checkbox', { name: /svg\.dimensions/ }));
        expect(text()).toContain('This SVG has a viewBox, so width scales it.');
    });

    it('says when dimensions changes nothing', () => {
        render(<SvgReactDemo />);
        const note = 'This SVG has no width or height, so dimensions changes nothing';
        expect(document.body.textContent).toContain(note);
        // icon adds a width and height, which dimensions off removes again
        fireEvent.click(screen.getByRole('checkbox', { name: /svg\.icon/ }));
        expect(document.body.textContent).not.toContain(note);
        fireEvent.click(screen.getByRole('checkbox', { name: /svg\.icon/ }));
        fireEvent.click(screen.getByRole('button', { name: 'stamp.svg' }));
        expect(document.body.textContent).not.toContain(note);
    });

    it('says when a prop does nothing for the SVG, or crops it', () => {
        render(<SvgReactDemo />);
        expect(document.body.textContent).toContain(
            'This SVG paints with currentColor, so color sets it.',
        );
        fireEvent.click(screen.getByRole('button', { name: 'stamp.svg' }));
        expect(document.body.textContent).toContain(
            'This SVG doesn’t use currentColor, so color changes nothing.',
        );
        // with its own height dropped, as nothing else sets one
        fireEvent.click(screen.getByRole('checkbox', { name: /svg\.dimensions/ }));
        expect(document.body.textContent).toContain(
            'This SVG has no viewBox, so width crops or pads it instead of scaling it.',
        );
    });

    describe('with your own SVG', () => {
        // The worker can’t start here, so it runs in this thread, without
        // OXVG: useYourSVG turns optimize off, and a test that leaves it on
        // says what OXVG answers. src/svg/optimizer.test.ts runs the real worker.
        beforeEach(() => {
            vi.stubGlobal('Worker', createInlineWorker());
            // a fresh pipeline, loaded by the demo, so its worker is made
            // from this test’s stub: the client keeps the one it started
            vi.resetModules();
        });
        afterEach(() => {
            vi.unstubAllGlobals();
        });

        const useYourSVG = () => {
            render(<SvgReactDemo />);
            fireEvent.click(screen.getByRole('button', { name: 'Your SVG' }));
            fireEvent.click(screen.getByRole('checkbox', { name: /^optimize/ }));
        };
        const paste = (svg: string) =>
            fireEvent.change(screen.getByRole('textbox', { name: 'Paste an SVG' }), {
                target: { value: svg },
            });

        it('asks for one until there is one', () => {
            useYourSVG();
            expect(document.body.textContent).toContain('Paste an SVG or upload one');
            expect(screen.queryByRole('img', { name: 'Example' })).toBe(null);
        });

        it('shows what the plugin makes of a paste, live in the Playground', async () => {
            useYourSVG();
            paste(
                '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4" width="40" height="40"><rect width="4" height="4" fill="currentColor"/></svg>',
            );
            expect(
                (await screen.findByRole('generic', { name: 'pasted.svg?react' }))
                    .textContent,
            ).toContain('export default SvgPasted');
            const image = await screen.findByRole('img', { name: 'Example' });
            expect(image.querySelector('rect')).not.toBe(null);
            expect(image.getAttribute('height')).toBe('40');
            expect(document.body.textContent).toContain('The component sets height="40"');
            expect(document.body.textContent).toContain(
                'This SVG paints with currentColor, so color sets it.',
            );
        });

        it('says where an invalid paste goes wrong, in place of the panes it stops', async () => {
            useYourSVG();
            paste('<svg>\n<g></path></svg>');
            expect((await screen.findByRole('alert')).textContent).toMatch(
                /^Line 2, column \d+: expected <\/g> but found <\/path>$/,
            );
            expect(screen.queryByRole('generic', { name: 'pasted.svg?react' })).toBe(
                null,
            );
        });

        it('says when OXVG didn’t load, and that the module needs it only to optimize', async () => {
            vi.stubGlobal(
                'Worker',
                createInlineWorker(() => ({ unavailable: 'TypeError: Failed to fetch' })),
            );
            render(<SvgReactDemo />);
            fireEvent.click(screen.getByRole('button', { name: 'Your SVG' }));
            paste('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>');
            expect(
                await screen.findByText(
                    'OXVG didn’t load (TypeError: Failed to fetch), so this SVG can’t be optimized here. Turn optimize off to see the module generated from the SVG as written.',
                ),
            ).toBeTruthy();
        });

        it('says when OXVG makes an SVG larger, rather than smaller', async () => {
            vi.stubGlobal(
                'Worker',
                createInlineWorker(({ svg }) => ({
                    optimized: `${svg}<!--${'x'.repeat(46)}-->`,
                })),
            );
            render(<SvgReactDemo />);
            fireEvent.click(screen.getByRole('button', { name: 'Your SVG' }));
            paste('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>');
            expect(
                (await screen.findByRole('heading', { name: /^Optimized/ })).textContent,
            ).toBe('Optimized · 112 bytes, 90% larger');
        });

        it('starts a pasted SVG from the example props, but keeps them while it’s edited', async () => {
            useYourSVG();
            const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>';
            const textbox = screen.getByRole('textbox', { name: 'Paste an SVG' });
            fireEvent.paste(textbox);
            paste(svg);
            await screen.findByRole('img', { name: 'Example' });
            const color = () => screen.getByRole('textbox', { name: 'color' });
            fireEvent.change(color(), { target: { value: 'red' } });
            // typing into the paste is the same SVG, changed
            paste(svg.replace('1 1', '2 2'));
            await screen.findByText(/viewBox="0 0 2 2"/);
            expect(color()).toHaveProperty('value', 'red');
            // a paste is a new one
            fireEvent.paste(textbox);
            paste(svg.replace('1 1', '3 3'));
            await screen.findByText(/viewBox="0 0 3 3"/);
            expect(color()).toHaveProperty('value', '#ffe600');
        });

        it('builds the file picked last, however long each takes to read', async () => {
            useYourSVG();
            const reads: Array<(text: string) => void> = [];
            const pick = (name: string) => {
                const file = new File([], name, { type: 'image/svg+xml' });
                file.text = () => new Promise((resolve) => reads.push(resolve));
                fireEvent.change(screen.getByLabelText('or upload one'), {
                    target: { files: [file] },
                });
            };
            pick('first.svg');
            pick('second.svg');
            const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>';
            reads[1]!(svg);
            await screen.findByRole('generic', { name: 'second.svg?react' });
            reads[0]!(svg);
            // long enough for the first file to be built, if it were
            await new Promise((resolve) => setTimeout(resolve, 300));
            expect(screen.queryByRole('generic', { name: 'first.svg?react' })).toBe(null);
            expect(
                screen.getByRole('generic', { name: 'second.svg?react' }),
            ).toBeTruthy();
        });

        it('names the component after an uploaded file', async () => {
            useYourSVG();
            const file = new File(
                ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>'],
                'arrow-left.svg',
                { type: 'image/svg+xml' },
            );
            fireEvent.change(screen.getByLabelText('or upload one'), {
                target: { files: [file] },
            });
            expect(
                (await screen.findByRole('generic', { name: 'arrow-left.svg?react' }))
                    .textContent,
            ).toContain('export default SvgArrowLeft');
        });
    });
    it('says when the visitor’s pipeline doesn’t load, and only once they use it', async () => {
        // the chunk, as a deploy that replaced it or a lost connection leaves it
        vi.resetModules();
        vi.doMock('../../svg/visitor.js', () => {
            throw new Error('Failed to fetch dynamically imported module');
        });
        const { default: Demo } = await import('./SvgReactDemo.js');
        const consoleError = vi
            .spyOn(console, 'error')
            .mockImplementation(() => undefined);
        render(<Demo />);
        const button = screen.getByRole('button', { name: 'Your SVG' });
        // the prefetch fails without a word: nothing has been asked of it yet
        fireEvent.pointerEnter(button);
        fireEvent.focus(button);
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(screen.queryByRole('alert')).toBe(null);
        fireEvent.click(button);
        fireEvent.change(screen.getByRole('textbox', { name: 'Paste an SVG' }), {
            target: { value: '<svg/>' },
        });
        expect((await screen.findByRole('alert')).textContent).toBe(
            'The playground’s code didn’t load. Reload the page to try again.',
        );
        consoleError.mockRestore();
        vi.doUnmock('../../svg/visitor.js');
    });
});
