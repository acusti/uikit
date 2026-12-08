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

    const uses = (svg: string) => getSVGTraits(svg).usesCurrentColor;

    it('finds currentColor wherever it paints, in any case', () => {
        expect(uses('<svg><path fill="currentColor"/></svg>')).toBe(true);
        expect(uses('<svg><path stop-color=" CurrentColor "/></svg>')).toBe(true);
        expect(uses('<svg><path style="stroke: currentcolor"/></svg>')).toBe(true);
        expect(uses('<svg><style>.a{fill:CURRENTCOLOR}</style></svg>')).toBe(true);
        expect(uses('<svg><style><![CDATA[.a{fill:currentColor}]]></style></svg>')).toBe(
            true,
        );
        // an entity decodes to the keyword, and a url() falls back to it
        expect(uses('<svg><path fill="&#99;urrentColor"/></svg>')).toBe(true);
        expect(uses('<svg><path fill="url(#a) currentColor"/></svg>')).toBe(true);
        expect(uses('<svg><path fill="#000"/></svg>')).toBe(false);
    });

    it('ignores currentColor where it doesn’t paint', () => {
        // a comment, text, and an attribute that only mentions it
        expect(uses('<svg><!-- currentColor --><path fill="#000"/></svg>')).toBe(false);
        expect(uses('<svg><title>currentColor</title></svg>')).toBe(false);
        expect(uses('<svg><path aria-label="fill with currentColor"/></svg>')).toBe(
            false,
        );
        // CSS that only has it in a comment, or in a longer name
        expect(uses('<svg><style>/* currentColor */ .a{fill:red}</style></svg>')).toBe(
            false,
        );
        expect(uses('<svg><path style="--currentcolor-ish: red"/></svg>')).toBe(false);
    });

    it('reads a document with a prolog, as the plugin’s parser does', () => {
        expect(
            getSVGTraits('<?xml version="1.0"?>\n<!-- a -->\n<svg viewBox="0 0 1 1"/>'),
        ).toEqual({
            hasViewBox: true,
            height: null,
            usesCurrentColor: false,
            width: null,
        });
    });

    it('reads the root’s own width and height, as written', () => {
        expect(
            getSVGTraits('<svg width="96px" height="2em"><svg height="1"/></svg>'),
        ).toEqual({
            hasViewBox: false,
            height: '2em',
            usesCurrentColor: false,
            width: '96px',
        });
    });

    it('throws on a document with no root, as the plugin’s parser does', () => {
        expect(() => getSVGTraits('')).toThrow('no root element');
    });
});
