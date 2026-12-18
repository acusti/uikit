// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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
            'wordmark.svg',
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

    it('leaves explicit root fill alone and uses color for outline icons (Lucide shape)', () => {
        const entry = createEntry(
            { componentName: 'SvgAlert', name: 'alert.svg' },
            {
                acceptsFill: true,
                acceptsStroke: true,
                Component: () => null,
                currentColor: 'root-stroke',
                hasRootFill: true,
                hasViewBox: true,
                renderedHeight: null,
            },
        );
        expect(entry.example).toMatchObject({ color: '#ff0090' });
        expect(entry.example).not.toHaveProperty('fill');
        expect(entry.example).not.toHaveProperty('stroke');
        expect(entry.controls.color.note).toEqual({
            subject: 'alert.svg',
            text: 'root stroke uses currentColor, so color sets it until stroke is set.',
            tone: 'active',
        });
    });

    it('renders the component the plugin builds with the options picked', () => {
        render(<SvgReactDemo />);
        fireEvent.click(screen.getByRole('button', { name: 'stamp.svg' }));
        expect(getImage().getAttribute('height')).toBe('96');
        // turning dimensions off removes the root’s width and height, so
        // only the Playground’s width is left
        fireEvent.click(screen.getByRole('checkbox', { name: /svg\.dimensions/ }));
        expect(getImage().hasAttribute('height')).toBe(false);
        expect(getImage().getAttribute('width')).toBe('14rem');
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
        expect(text()).toContain('wordmark.svg: has a viewBox, so width scales it.');
        // icon sizes the root 1em square, so the Playground’s width only
        // widens the box around a drawing that stays 1em tall
        fireEvent.click(screen.getByRole('checkbox', { name: /svg\.icon/ }));
        expect(getImage().getAttribute('height')).toBe('1em');
        expect(text()).toContain(
            'wordmark.svg: sets height="1em", so width pads or crops instead of scaling.',
        );
        // the same for an SVG with its own height, as long as dimensions keeps it
        fireEvent.click(screen.getByRole('checkbox', { name: /svg\.icon/ }));
        fireEvent.click(screen.getByRole('button', { name: 'illustrator.svg' }));
        // OXVG drops the px
        expect(text()).toContain('illustrator.svg: sets height="96"');
        fireEvent.click(screen.getByRole('checkbox', { name: /svg\.dimensions/ }));
        expect(text()).toContain('illustrator.svg: has a viewBox, so width scales it.');
    });

    it('says when dimensions changes nothing', () => {
        render(<SvgReactDemo />);
        const note =
            'This SVG has no width or height, so svg.dimensions has no effect unless svg.icon is enabled.';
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
        // all three paint props show with SVG-specific notes; stroke starts unset
        expect(screen.getByRole('textbox', { name: 'color' })).toBeTruthy();
        expect(document.body.textContent).toContain(
            'wordmark.svg: root fill uses currentColor; clear fill to control it with color.',
        );
        expect(document.body.textContent).toContain(
            'wordmark.svg: shapes without their own fill inherit this.',
        );
        expect(document.body.textContent).toContain(
            'wordmark.svg: shapes without their own stroke inherit this.',
        );
        expect(getImage().getAttribute('fill')).toBe('#ff0090');
        expect(getImage().hasAttribute('stroke')).toBe(false);
        // clearing fill leaves the root’s own fill="currentColor" intact
        fireEvent.change(screen.getByRole('textbox', { name: 'fill' }), {
            target: { value: '' },
        });
        expect(getImage().getAttribute('fill')).toBe('currentColor');
        // picking a colour via the native swatch updates the live SVG directly
        fireEvent.change(screen.getByLabelText('Pick fill'), {
            target: { value: '#ffe600' },
        });
        fireEvent.change(screen.getByLabelText('Pick stroke'), {
            target: { value: '#35c3ed' },
        });
        expect(getImage().getAttribute('fill')).toBe('#ffe600');
        expect(getImage().getAttribute('stroke')).toBe('#35c3ed');
        fireEvent.click(screen.getByRole('button', { name: 'illustrator.svg' }));
        expect(document.body.textContent).toContain(
            'illustrator.svg: paints with currentColor, so color sets it.',
        );
        expect(document.body.textContent).toContain(
            'illustrator.svg: every shape sets its own fill, so fill changes nothing.',
        );
        fireEvent.click(screen.getByRole('button', { name: 'badge.svg' }));
        expect(document.body.textContent).toContain(
            'badge.svg: doesn’t use currentColor, so color changes nothing.',
        );
        expect(document.body.textContent).toContain(
            'badge.svg: every shape sets its own fill, so fill changes nothing.',
        );
        expect(document.body.textContent).toContain(
            'badge.svg: every shape sets its own stroke, so stroke changes nothing.',
        );
        fireEvent.click(screen.getByRole('button', { name: 'stamp.svg' }));
        // with its own height dropped, as nothing else sets one
        fireEvent.click(screen.getByRole('checkbox', { name: /svg\.dimensions/ }));
        expect(document.body.textContent).toContain(
            'stamp.svg: has no viewBox, so width crops or pads instead of scaling.',
        );
    });

    it('changes the preview canvas colour and contrasting ink without adding a prop', () => {
        render(<SvgReactDemo />);
        const preview = screen.getByRole('group', { name: 'SvgWordmark, live' });
        expect(preview.style.backgroundColor).toBe('#ffffff');
        expect(preview.style.color).toBe('#141414');
        fireEvent.click(screen.getByRole('button', { name: 'Dark' }));
        expect(preview.style.backgroundColor).toBe('#141414');
        expect(preview.style.color).toBe('#ffffff');
        fireEvent.change(screen.getByLabelText('Pick canvas color'), {
            target: { value: '#35c3ed' },
        });
        expect(preview.style.backgroundColor).toBe('#35c3ed');
        expect(preview.style.color).toBe('#141414');
        fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
        expect(preview.style.backgroundColor).toBe('#ffffff');
        expect(preview.style.color).toBe('#141414');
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
            // the optimizer adds it to the page’s head, which outlives a render
            document.head.querySelector('link[rel="prefetch"]')?.remove();
        });

        const useYourSVG = () => {
            render(<SvgReactDemo />);
            fireEvent.click(screen.getByRole('button', { name: 'Your SVG' }));
            fireEvent.click(screen.getByRole('checkbox', { name: /^optimize/ }));
        };
        const getPasteBox = () =>
            screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Paste an SVG' });
        // an edit to what’s in the box, as typing makes
        const paste = (svg: string) =>
            fireEvent.change(getPasteBox(), { target: { value: svg } });
        // a paste over everything in the box: a new SVG
        const pasteNew = (svg: string) => {
            const box = getPasteBox();
            box.setSelectionRange(0, box.value.length);
            fireEvent.paste(box);
            paste(svg);
        };
        const SQUARE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>';

        it('asks for one until there is one, keeping the example in the Playground', () => {
            render(<SvgReactDemo />);
            const example = getImage();
            fireEvent.click(screen.getByRole('button', { name: 'Your SVG' }));
            expect(document.body.textContent).toContain('Paste an SVG or upload one');
            const upload = screen.getByLabelText('or upload one');
            expect(
                document.getElementById(upload.getAttribute('aria-describedby')!)!
                    .textContent,
            ).toBe('No file chosen');
            // the same element: nothing above the options moved
            expect(getImage()).toBe(example);
        });

        it('keeps the last component and its props while the SVG is invalid', async () => {
            useYourSVG();
            pasteNew(SQUARE);
            await screen.findByRole('generic', { name: 'pasted.svg?react' });
            const image = getImage();
            const fill = () => screen.getByRole('textbox', { name: 'fill' });
            fireEvent.change(fill(), { target: { value: 'red' } });
            // half typed
            paste(SQUARE.replace('/>', ''));
            await screen.findByRole('heading', { name: 'Invalid SVG' });
            expect(getImage()).toBe(image);
            expect(fill()).toHaveProperty('value', 'red');
            paste(SQUARE.replace('1 1', '2 2'));
            await waitFor(() =>
                expect(getImage().getAttribute('viewBox')).toBe('0 0 2 2'),
            );
            expect(fill()).toHaveProperty('value', 'red');
        });

        it('says it’s generating only once a build runs long', async () => {
            // a worker that never answers, as OXVG’s first load can take a while
            vi.stubGlobal(
                'Worker',
                class extends EventTarget {
                    postMessage = () => undefined;
                    terminate = () => undefined;
                },
            );
            render(<SvgReactDemo />);
            fireEvent.click(screen.getByRole('button', { name: 'Your SVG' }));
            pasteNew(SQUARE);
            await new Promise((resolve) => setTimeout(resolve, 250));
            expect(screen.getByRole('status').textContent).not.toContain('Generating');
            await waitFor(() =>
                expect(screen.getByRole('status').textContent).toBe('Generating…'),
            );
        });

        it('prefetches OXVG’s wasm once the visitor picks “Your SVG”, not on hover', async () => {
            render(<SvgReactDemo />);
            const button = screen.getByRole('button', { name: 'Your SVG' });
            const getPrefetch = () => document.head.querySelector('link[rel="prefetch"]');
            fireEvent.pointerEnter(button);
            fireEvent.focus(button);
            await new Promise((resolve) => setTimeout(resolve, 50));
            expect(getPrefetch()).toBe(null);
            fireEvent.click(button);
            await waitFor(() => expect(getPrefetch()).not.toBe(null));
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
            expect(document.body.textContent).toContain('pasted.svg: sets height="40"');
            expect(document.body.textContent).toContain(
                'pasted.svg: paints with currentColor, so color sets it.',
            );
        });

        it('says where an invalid paste goes wrong, in place of the panes it stops', async () => {
            useYourSVG();
            pasteNew('<svg>\n<g></path></svg>');
            await screen.findByRole('heading', { name: 'Invalid SVG' });
            const message = /Line 2, column \d+: expected <\/g> but found <\/path>$/;
            // read politely, once the build settles, rather than as an alert
            // at every pause in typing
            expect(screen.queryByRole('alert')).toBe(null);
            expect(screen.getByRole('status').textContent).toMatch(message);
            const box = getPasteBox();
            expect(box.getAttribute('aria-invalid')).toBe('true');
            expect(
                document.getElementById(box.getAttribute('aria-describedby')!)!
                    .textContent,
            ).toMatch(message);
            expect(screen.queryByRole('generic', { name: 'pasted.svg?react' })).toBe(
                null,
            );
            // an edit isn’t marked with the last build’s error while it rebuilds
            paste(SQUARE);
            expect(box.getAttribute('aria-invalid')).not.toBe('true');
            expect(box.getAttribute('aria-describedby')).toBe(null);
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
            pasteNew(svg);
            await screen.findByRole('generic', { name: 'pasted.svg?react' });
            const fill = () => screen.getByRole('textbox', { name: 'fill' });
            fireEvent.change(fill(), { target: { value: 'red' } });
            // typing into the paste is the same SVG, changed
            paste(svg.replace('1 1', '2 2'));
            await waitFor(() =>
                expect(getImage().getAttribute('viewBox')).toBe('0 0 2 2'),
            );
            expect(fill()).toHaveProperty('value', 'red');
            // a fragment pasted into it is an edit too
            const box = getPasteBox();
            box.setSelectionRange(5, 5);
            fireEvent.paste(box);
            paste(svg.replace('<svg ', '<svg id="a" ').replace('2 2', '1 1'));
            await waitFor(() => expect(getImage().getAttribute('id')).toBe('a'));
            expect(fill()).toHaveProperty('value', 'red');
            // a paste over it that changes nothing (the same text, or no
            // text at all) fires no change, and the next edit is still an edit
            box.setSelectionRange(0, box.value.length);
            fireEvent.paste(box);
            await new Promise((resolve) => setTimeout(resolve));
            paste(svg.replace('<svg ', '<svg id="b" '));
            await waitFor(() => expect(getImage().getAttribute('id')).toBe('b'));
            expect(fill()).toHaveProperty('value', 'red');
            // a paste over it is a new one
            pasteNew(svg.replace('1 1', '3 3'));
            await waitFor(() =>
                expect(getImage().getAttribute('viewBox')).toBe('0 0 3 3'),
            );
            expect(fill()).toHaveProperty('value', '');
        });

        it('takes a file dropped on the upload control, named by the text on its button', async () => {
            useYourSVG();
            // voice control targets it by the button’s visible text
            const input = screen.getByLabelText('Choose a file', { exact: false });
            expect(input).toBe(screen.getByLabelText('or upload one', { exact: false }));
            const file = new File([SQUARE], 'dropped.svg', { type: 'image/svg+xml' });
            const target = screen.getByText('Choose a file');
            // the browser opens a dropped file in the tab unless the drop is taken
            const dataTransfer = { files: [file], types: ['Files'] };
            expect(fireEvent.dragOver(target, { dataTransfer })).toBe(false);
            expect(fireEvent.drop(target, { dataTransfer })).toBe(false);
            expect(
                (await screen.findByRole('generic', { name: 'dropped.svg?react' }))
                    .textContent,
            ).toContain('export default SvgDropped');
        });

        it('takes a file dropped on the paste box, and leaves a text drop to it', async () => {
            useYourSVG();
            const box = getPasteBox();
            // text dragged into the box is the box’s to insert
            const text = { files: [], types: ['text/plain'] };
            expect(fireEvent.dragOver(box, { dataTransfer: text })).toBe(true);
            expect(fireEvent.drop(box, { dataTransfer: text })).toBe(true);
            // a file would otherwise open in place of the page
            const file = new File([SQUARE], 'onto-box.svg', { type: 'image/svg+xml' });
            const files = { files: [file], types: ['Files'] };
            expect(fireEvent.dragOver(box, { dataTransfer: files })).toBe(false);
            expect(fireEvent.drop(box, { dataTransfer: files })).toBe(false);
            expect(
                (await screen.findByRole('generic', { name: 'onto-box.svg?react' }))
                    .textContent,
            ).toContain('export default SvgOntoBox');
        });

        it('says when a file can’t be read, and keeps the SVG it had', async () => {
            useYourSVG();
            pasteNew(SQUARE);
            await screen.findByRole('generic', { name: 'pasted.svg?react' });
            const file = new File([], 'gone.svg', { type: 'image/svg+xml' });
            file.text = () =>
                Promise.reject(new DOMException('File was moved', 'NotReadableError'));
            fireEvent.change(screen.getByLabelText('or upload one'), {
                target: { files: [file] },
            });
            expect(
                await screen.findByText('gone.svg couldn’t be read: File was moved'),
            ).toBeTruthy();
            expect(getPasteBox().value).toBe(SQUARE);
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
            // cleared, so picking the same file again starts it over, and the
            // control names the file in the browser’s place
            const input = screen.getByLabelText<HTMLInputElement>('or upload one');
            expect(input.value).toBe('');
            expect(
                document.getElementById(input.getAttribute('aria-describedby')!)!
                    .textContent,
            ).toBe('arrow-left.svg');
            // an edit is still that file
            paste(SQUARE.replace('1 1', '2 2'));
            await waitFor(() =>
                expect(getImage().getAttribute('viewBox')).toBe('0 0 2 2'),
            );
            expect(
                screen.getByRole('generic', { name: 'arrow-left.svg?react' }).textContent,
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
