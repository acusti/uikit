// What an SVG’s markup says about how the generated component’s props will
// act on it, for the notes beside the props panel. Read from the markup the
// component renders, after any optimization, since OXVG can rewrite both.
import { parseSVG, type XMLElement } from '../../../vite-plugin-svg-react/src/parse.js';

export type SVGTraits = {
    /** whether a width or height scales the drawing, rather than cropping it */
    hasViewBox: boolean;
    /** the root’s height and width, as written, if it has them */
    height: null | string;
    /** whether the color prop reaches anything */
    usesCurrentColor: boolean;
    width: null | string;
};

// the keyword, in any case, as CSS reads it, and not inside a longer name
const CURRENT_COLOR = /(?<![\w-])currentcolor(?![\w-])/i;
const CSS_COMMENT = /\/\*[\s\S]*?\*\//g;

// attributes that name or describe an element rather than paint it
const isLabel = (name: string) =>
    name === 'id' || name === 'class' || /^(?:aria|data)-/.test(name);

/**
 * the root’s height as the generated component renders it: dimensions off
 * removes it, and icon makes it 1em; otherwise it’s the root’s own (the
 * plugin’s README, under svg)
 */
export function getRenderedHeight(
    { dimensions, icon }: { dimensions: boolean; icon: boolean },
    height: null | string,
): null | string {
    if (!dimensions) return null;
    return icon ? '1em' : height;
}

export function getSVGTraits(svg: string): SVGTraits {
    const root = parseSVG(svg);
    return {
        hasViewBox: root.attributes.has('viewBox'),
        height: root.attributes.get('height') ?? null,
        usesCurrentColor: paintsWithCurrentColor(root),
        width: root.attributes.get('width') ?? null,
    };
}

// Where currentColor paints, read from the parsed tree, so comments are gone
// and entities decoded: as a token in an attribute’s value (a fill, or a
// url() with it as the fallback), or in CSS, in a style attribute or a
// <style> element. Text, and attributes that name or describe an element,
// don’t count.
function paintsWithCurrentColor(element: XMLElement): boolean {
    for (const [name, value] of element.attributes) {
        if (isLabel(name)) continue;
        if (
            CURRENT_COLOR.test(name === 'style' ? value.replace(CSS_COMMENT, '') : value)
        ) {
            return true;
        }
    }
    return element.children.some((child) =>
        child.type === 'element'
            ? paintsWithCurrentColor(child)
            : element.name === 'style' &&
              CURRENT_COLOR.test(child.value.replace(CSS_COMMENT, '')),
    );
}
