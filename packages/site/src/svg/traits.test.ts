import { describe, expect, it } from 'vitest';

import { getSVGTraits } from './traits.js';

describe('getSVGTraits', () => {
    it('finds a viewBox on the root only', () => {
        expect(getSVGTraits('<svg viewBox="0 0 1 1"/>').hasViewBox).toBe(true);
        expect(getSVGTraits('<svg width="1"/>').hasViewBox).toBe(false);
        // a nested <svg> or <symbol> with one doesn’t scale the root
        expect(
            getSVGTraits('<svg><symbol viewBox="0 0 1 1"/><svg viewBox="0 0 1 1"/></svg>')
                .hasViewBox,
        ).toBe(false);
        // XML names are case-sensitive, and browsers ignore viewbox
        expect(getSVGTraits('<svg viewbox="0 0 1 1"/>').hasViewBox).toBe(false);
    });

    it('finds currentColor wherever CSS would read it, in any case', () => {
        const uses = (svg: string) => getSVGTraits(svg).usesCurrentColor;
        expect(uses('<svg><path fill="currentColor"/></svg>')).toBe(true);
        expect(uses('<svg><path style="stroke: currentcolor"/></svg>')).toBe(true);
        expect(uses('<svg><style>.a{fill:CURRENTCOLOR}</style></svg>')).toBe(true);
        expect(uses('<svg><path fill="#000"/></svg>')).toBe(false);
    });

    it('reads a document with a prolog, as the plugin’s parser does', () => {
        expect(
            getSVGTraits('<?xml version="1.0"?>\n<!-- a -->\n<svg viewBox="0 0 1 1"/>'),
        ).toEqual({ hasViewBox: true, usesCurrentColor: false });
    });
});
