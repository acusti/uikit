// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { createRegistry, validateProps } from '../../playground/registry.js';
import SvgReactDemo, { SVG_FILE, triangleEntry } from './SvgReactDemo.js';

afterEach(cleanup);

describe('the svg-react demo', () => {
    it('has a valid example', () => {
        expect(validateProps(triangleEntry, triangleEntry.example)).toEqual([]);
        expect(() => createRegistry([triangleEntry])).not.toThrow();
    });

    it('shows the module the plugin generates, and renders the SVG with its props', () => {
        render(<SvgReactDemo />);
        expect(document.body.textContent).toContain('export default SvgTriangle');
        expect(document.body.textContent).toContain(SVG_FILE.replace(/^src\//, ''));
        const image = screen.getByRole('img', { name: 'Data' });
        expect(image.getAttribute('color')).toBe('#ffe600');
    });

    it('passes any color text to the SVG, a named colour included', () => {
        render(<SvgReactDemo />);
        fireEvent.change(screen.getByRole('textbox', { name: 'color' }), {
            target: { value: 'red' },
        });
        expect(screen.getByRole('img', { name: 'Data' }).getAttribute('color')).toBe(
            'red',
        );
    });
});
