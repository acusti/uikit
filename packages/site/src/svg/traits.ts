// What an SVG’s markup says about how the generated component’s props will
// act on it, for the notes beside the props panel. Read from the markup the
// component renders, after any optimization, since OXVG can rewrite both.
import { parseSVG, type XMLElement } from '../../../vite-plugin-svg-react/src/parse.js';

export type SVGTraits = {
    /** whether a width or height scales the drawing, rather than cropping it */
    hasViewBox: boolean;
    /** whether the color prop reaches anything */
    usesCurrentColor: boolean;
};

// the keyword, in any case, as CSS reads it, and not inside a longer name
const CURRENT_COLOR = /(?<![\w-])currentcolor(?![\w-])/i;
const CSS_COMMENT = /\/\*[\s\S]*?\*\//g;

const isCurrentColorCSS = (css: string) =>
    CURRENT_COLOR.test(css.replace(CSS_COMMENT, ''));

export function getSVGTraits(svg: string): SVGTraits {
    const root = parseSVG(svg);
    return {
        hasViewBox: root.attributes.has('viewBox'),
        usesCurrentColor: paintsWithCurrentColor(root),
    };
}

// Where currentColor paints: a presentation attribute whose whole value is
// the keyword, or CSS, in a style attribute or a <style> element. Text,
// comments and other attributes that merely mention it don’t count.
function paintsWithCurrentColor(element: XMLElement): boolean {
    for (const [name, value] of element.attributes) {
        if (
            name === 'style'
                ? isCurrentColorCSS(value)
                : /^\s*currentcolor\s*$/i.test(value)
        ) {
            return true;
        }
    }
    return element.children.some((child) =>
        child.type === 'element'
            ? paintsWithCurrentColor(child)
            : element.name === 'style' && isCurrentColorCSS(child.value),
    );
}
