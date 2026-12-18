import { describe, expect, it } from 'vitest';

import { generateComponentModule } from '../../../vite-plugin-svg-react/src/generate.js';
import { getRenderedHeight, getSVGTraits } from './traits.js';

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

    const uses = (svg: string) => getSVGTraits(svg).currentColor !== 'none';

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
            acceptsFill: false,
            acceptsStroke: false,
            currentColor: 'none',
            hasRootFill: false,
            hasViewBox: true,
            height: null,
            width: null,
        });
    });

    it('reads the root’s own width and height, as written', () => {
        expect(
            getSVGTraits('<svg width="96px" height="2em"><svg height="1"/></svg>'),
        ).toEqual({
            acceptsFill: false,
            acceptsStroke: false,
            currentColor: 'none',
            hasRootFill: false,
            hasViewBox: false,
            height: '2em',
            width: '96px',
        });
    });

    it('detects whether fill or stroke on the root reaches any shape', () => {
        // a shape with neither attribute inherits both; a root attribute is
        // overridden by {...props}, so root-only currentColor names the paint
        expect(
            getSVGTraits('<svg fill="currentColor" stroke="#000"><path d="M0 0"/></svg>'),
        ).toMatchObject({
            acceptsFill: true,
            acceptsStroke: true,
            currentColor: 'root-fill',
            hasRootFill: false,
        });
        // outline icons (Lucide, Feather, Heroicons): explicit root fill="none"
        // with stroke="currentColor"
        expect(
            getSVGTraits(
                '<svg fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 8v4"/></svg>',
            ),
        ).toMatchObject({
            acceptsFill: true,
            acceptsStroke: true,
            currentColor: 'root-stroke',
            hasRootFill: true,
        });
        // root fill="currentColor" overridden on every shape doesn’t reach anything
        expect(
            getSVGTraits('<svg fill="currentColor"><path fill="red" d="M0 0"/></svg>'),
        ).toMatchObject({
            acceptsFill: false,
            currentColor: 'none',
        });
        // root fill and stroke both currentColor
        expect(
            getSVGTraits(
                '<svg fill="currentColor" stroke="currentColor"><path d="M0 0"/></svg>',
            ),
        ).toMatchObject({
            acceptsFill: true,
            acceptsStroke: true,
            currentColor: 'root-both',
            hasRootFill: false,
        });
        // currentColor on a descendant or in <style> reports ‘inner’
        expect(
            getSVGTraits('<svg><path fill="currentColor" d="M0 0"/></svg>'),
        ).toMatchObject({
            acceptsFill: false,
            currentColor: 'inner',
        });
        // explicit attributes on every shape block root inheritance
        expect(
            getSVGTraits('<svg><rect fill="#000" stroke="#000"/></svg>'),
        ).toMatchObject({ acceptsFill: false, acceptsStroke: false });
        // inherit and unset pass root inheritance through, including in CSS
        expect(
            getSVGTraits('<svg><rect fill="inherit" stroke="unset"/></svg>'),
        ).toMatchObject({ acceptsFill: true, acceptsStroke: true });
        expect(
            getSVGTraits(
                '<svg><rect fill="red" style="fill: unset; stroke: inherit"/></svg>',
            ),
        ).toMatchObject({ acceptsFill: true, acceptsStroke: true });
        // a non-root group blocks inheritance for its descendants
        expect(
            getSVGTraits('<svg><g fill="#000" stroke="none"><circle r="1"/></g></svg>'),
        ).toMatchObject({ acceptsFill: false, acceptsStroke: false });
        // a line has stroke only, never fill
        expect(getSVGTraits('<svg><line x2="1"/></svg>')).toMatchObject({
            acceptsFill: false,
            acceptsStroke: true,
        });
        // shapes inside definitions aren’t rendered directly
        expect(
            getSVGTraits(
                '<svg><defs><clipPath id="c"><circle r="1"/></clipPath></defs></svg>',
            ),
        ).toMatchObject({ acceptsFill: false, acceptsStroke: false });
        // <use> inherits only when its referenced shape does, not when empty or filled
        expect(getSVGTraits('<svg><use/></svg>')).toMatchObject({
            acceptsFill: false,
            acceptsStroke: false,
        });
        expect(
            getSVGTraits(
                '<svg><defs><path id="p" fill="red"/></defs><use href="#p"/></svg>',
            ),
        ).toMatchObject({ acceptsFill: false, acceptsStroke: true });
        expect(
            getSVGTraits('<svg><defs><path id="p"/></defs><use xlink:href="#p"/></svg>'),
        ).toMatchObject({ acceptsFill: true, acceptsStroke: true });
        expect(
            getSVGTraits(
                '<svg><defs><symbol id="s"><rect/></symbol></defs><use href="#s"/></svg>',
            ),
        ).toMatchObject({ acceptsFill: true, acceptsStroke: true });
        expect(
            getSVGTraits(
                '<svg><defs><use id="a" href="#a"/></defs><use href="#a"/></svg>',
            ),
        ).toMatchObject({ acceptsFill: false, acceptsStroke: false });
        // inline style or a <style> rule overrides presentation attributes,
        // including on the root
        expect(
            getSVGTraits('<svg style="fill: red"><path d="M0 0"/></svg>'),
        ).toMatchObject({ acceptsFill: false, acceptsStroke: true });
        expect(
            getSVGTraits(
                '<svg><style>.a{fill:currentColor;stroke:none}</style><path class="a" d="M0 0"/></svg>',
            ),
        ).toMatchObject({ acceptsFill: false, acceptsStroke: false });
        // selectors with combinators or attribute selectors aren’t evaluated,
        // so they don’t falsely claim fill/stroke changes nothing
        expect(
            getSVGTraits(
                '<svg><style>.dark path{fill:red} path[data-paint]{stroke:blue}</style><path d="M0 0"/></svg>',
            ),
        ).toMatchObject({ acceptsFill: true, acceptsStroke: true });
        // CSS comments don’t count as declarations, and stroke-width doesn’t set stroke
        expect(
            getSVGTraits(
                '<svg><style>/* fill: red */ .a{stroke-width:2}</style><path class="a" d="M0 0"/></svg>',
            ),
        ).toMatchObject({ acceptsFill: true, acceptsStroke: true });
        // one unstyled shape is enough even when siblings set their own paint
        expect(
            getSVGTraits(
                '<svg><rect fill="#35c3ed" stroke="#141414"/><path d="M0 0"/></svg>',
            ),
        ).toMatchObject({ acceptsFill: true, acceptsStroke: true });
    });

    it('throws on a document with no root, as the plugin’s parser does', () => {
        expect(() => getSVGTraits('')).toThrow('no root element');
    });
});

describe('getRenderedHeight', () => {
    // the root’s height in the module, written as a string or a number
    const HEIGHT = /^const \w+ = .*?<svg\b[^>]*?\sheight=(?:"([^"]*)"|\{([^}]*)\})/m;

    it('gives the height the component renders, as the plugin generates it', () => {
        // a number, a unit the plugin keeps as a string, a percentage, and none
        const svgs = [
            '<svg width="96" height="64"/>',
            '<svg width="6em" height="4em"/>',
            '<svg width="100%" height="50%"/>',
            '<svg viewBox="0 0 1 1"/>',
        ];
        for (const svg of svgs) {
            for (const dimensions of [false, true]) {
                for (const icon of [false, true]) {
                    const match = HEIGHT.exec(
                        generateComponentModule(svg, 'a.svg', { dimensions, icon }),
                    );
                    expect({
                        dimensions,
                        height: getRenderedHeight(
                            { dimensions, icon },
                            getSVGTraits(svg).height,
                        ),
                        icon,
                        svg,
                    }).toEqual({
                        dimensions,
                        height: match == null ? null : (match[1] ?? match[2]),
                        icon,
                        svg,
                    });
                }
            }
        }
    });
});
