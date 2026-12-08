// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import examples from 'virtual:svg-react-examples';

import { createRegistry, validateProps } from '../../playground/registry.js';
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
});
