// What an SVG’s markup says about how the generated component’s props will
// act on it, for the notes beside the props panel. Read from the markup the
// component renders, after any optimization, since OXVG can rewrite both.
import { parseSVG } from '../../../vite-plugin-svg-react/src/parse.js';

export type SVGTraits = {
    /** whether a width or height scales the drawing, rather than cropping it */
    hasViewBox: boolean;
    /** whether the color prop reaches anything */
    usesCurrentColor: boolean;
};

export function getSVGTraits(svg: string): SVGTraits {
    const root = parseSVG(svg);
    return {
        hasViewBox: root.attributes.has('viewBox'),
        // in an attribute, a style or a <style>, in any case, as CSS reads it
        usesCurrentColor: /currentcolor/i.test(svg),
    };
}
