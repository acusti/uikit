// What an SVG’s markup says about how the generated component’s props will
// act on it, for the notes beside the props panel. Read from the markup the
// component renders, after any optimization, since OXVG can rewrite both.
import { parseSVG, type XMLElement } from '../../../vite-plugin-svg-react/src/parse.js';

export type CurrentColorUsage =
    | 'inner'
    | 'none'
    | 'root-both'
    | 'root-fill'
    | 'root-stroke';

export type SVGTraits = {
    /** whether a fill prop on the root reaches at least one shape */
    acceptsFill: boolean;
    /** whether a stroke prop on the root reaches at least one shape */
    acceptsStroke: boolean;
    /**
     * Where currentColor paints: 'inner' for descendants or CSS (so color works
     * directly), 'root-fill' / 'root-stroke' / 'root-both' when a root attribute
     * uses currentColor and reaches a shape, or 'none'.
     */
    currentColor: CurrentColorUsage;
    /** whether the root <svg> sets an explicit non-currentColor fill (e.g. fill="none" on outline icons) */
    hasRootFill: boolean;
    /** whether a width or height scales the drawing, rather than cropping it */
    hasViewBox: boolean;
    /** the root’s height and width, as written, if it has them */
    height: null | string;
    width: null | string;
};

type PaintProperty = 'fill' | 'stroke';

type StyleRule = {
    declarations: string;
    selectors: ReadonlyArray<string>;
};

// the keyword, in any case, as CSS reads it, and not inside a longer name
const CURRENT_COLOR = /(?<![\w-])currentcolor(?![\w-])/i;
const CSS_COMMENT = /\/\*[\s\S]*?\*\//g;

// definitions and metadata whose descendants don’t paint directly
const NON_RENDERED = new Set([
    'clipPath',
    'defs',
    'desc',
    'filter',
    'linearGradient',
    'marker',
    'mask',
    'metadata',
    'pattern',
    'radialGradient',
    'script',
    'style',
    'symbol',
    'title',
]);

// shapes that paint a stroke (and all except line also paint a fill)
const STROKE_SHAPES = new Set([
    'circle',
    'ellipse',
    'line',
    'path',
    'polygon',
    'polyline',
    'rect',
    'text',
]);

// CSS keywords that inherit for fill and stroke rather than blocking root paint
const PASS_THROUGH_PAINT = new Set(['inherit', 'unset']);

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
    const rules = collectStyleRules(root);
    const byId = collectById(root);
    const acceptsFill = inheritsRootPaint(root, 'fill', rules, byId, true);
    const acceptsStroke = inheritsRootPaint(root, 'stroke', rules, byId, true);
    const rootFill = root.attributes.get('fill')?.trim() ?? '';
    const rootStroke = root.attributes.get('stroke')?.trim() ?? '';
    const hasRootFill =
        rootFill !== '' &&
        !CURRENT_COLOR.test(rootFill) &&
        !PASS_THROUGH_PAINT.has(rootFill.toLowerCase());
    const rootFillCurrent = acceptsFill && CURRENT_COLOR.test(rootFill);
    const rootStrokeCurrent = acceptsStroke && CURRENT_COLOR.test(rootStroke);
    const currentColor: CurrentColorUsage = paintsWithCurrentColor(root, true)
        ? 'inner'
        : rootFillCurrent && rootStrokeCurrent
          ? 'root-both'
          : rootFillCurrent
            ? 'root-fill'
            : rootStrokeCurrent
              ? 'root-stroke'
              : 'none';
    return {
        acceptsFill,
        acceptsStroke,
        currentColor,
        hasRootFill,
        hasViewBox: root.attributes.has('viewBox'),
        height: root.attributes.get('height') ?? null,
        width: root.attributes.get('width') ?? null,
    };
}

function collectById(root: XMLElement): Map<string, XMLElement> {
    const byId = new Map<string, XMLElement>();
    const visit = (node: XMLElement) => {
        const id = node.attributes.get('id');
        if (id != null && id !== '' && !byId.has(id)) byId.set(id, node);
        for (const child of node.children) {
            if (child.type === 'element') visit(child);
        }
    };
    visit(root);
    return byId;
}

function collectStyleRules(element: XMLElement): Array<StyleRule> {
    const rules: Array<StyleRule> = [];
    const visit = (node: XMLElement) => {
        if (node.name === 'style') {
            const css = node.children
                .map((child) => (child.type === 'text' ? child.value : ''))
                .join('')
                .replace(CSS_COMMENT, '');
            // innermost blocks only: @-rule wrappers have a nested block instead
            for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
                const selectors = match[1]
                    .split(',')
                    .map((selector) => selector.trim())
                    .filter(Boolean);
                if (selectors.length > 0) {
                    rules.push({ declarations: match[2], selectors });
                }
            }
            return;
        }
        for (const child of node.children) {
            if (child.type === 'element') visit(child);
        }
    };
    visit(element);
    return rules;
}

/**
 * what a CSS declaration list says about a paint property: 'sets' for an
 * explicit paint, 'pass' for inherit/unset, or null when undeclared
 */
function readPaintDeclaration(
    declarations: string,
    property: PaintProperty,
): 'pass' | 'sets' | null {
    const pattern = new RegExp(`(?<![\\w-])${property}\\s*:\\s*([^;]+)`, 'gi');
    let result: 'pass' | 'sets' | null = null;
    for (const match of declarations.matchAll(pattern)) {
        const value = match[1]
            .replace(/\s*!important\s*$/i, '')
            .trim()
            .toLowerCase();
        if (value !== '') {
            result = PASS_THROUGH_PAINT.has(value) ? 'pass' : 'sets';
        }
    }
    return result;
}

/**
 * Whether an element matches a simple compound selector. Combinators and
 * attribute selectors aren’t evaluated, so they return false rather than
 * falsely claiming a prop changes nothing.
 */
function matchesSelector(element: XMLElement, selector: string): boolean {
    if (/[\s>+~[\]]/.test(selector)) return false;
    // pseudo-elements/classes stripped so e.g. path:first-child still matches path
    const base = selector.replace(/:+[\w-]+(?:\([^)]*\))?/g, '');
    if (base === '' || base === '*') return true;
    const classes = new Set((element.attributes.get('class') ?? '').split(/\s+/));
    const id = element.attributes.get('id');
    const tokens = base.match(/(?:[.#][\w-]+|[\w-]+)/g);
    if (tokens == null) return false;
    return tokens.every((token) => {
        if (token.startsWith('.')) return classes.has(token.slice(1));
        if (token.startsWith('#')) return id === token.slice(1);
        return element.name === token;
    });
}

function setsOwnPaint(
    element: XMLElement,
    property: PaintProperty,
    rules: ReadonlyArray<StyleRule>,
    isRoot: boolean,
): boolean {
    // inline style wins over <style> rules and presentation attributes
    const style = element.attributes.get('style');
    if (style != null) {
        const inline = readPaintDeclaration(style.replace(CSS_COMMENT, ''), property);
        if (inline != null) return inline === 'sets';
    }
    let fromStyle: 'pass' | 'sets' | null = null;
    for (const rule of rules) {
        if (!rule.selectors.some((selector) => matchesSelector(element, selector))) {
            continue;
        }
        const declared = readPaintDeclaration(rule.declarations, property);
        if (declared != null) fromStyle = declared;
    }
    if (fromStyle != null) return fromStyle === 'sets';
    // on the root, {...props} overrides presentation attributes
    if (isRoot) return false;
    const attribute = element.attributes.get(property);
    return attribute != null && !PASS_THROUGH_PAINT.has(attribute.trim().toLowerCase());
}

/**
 * whether a fill or stroke prop on the root <svg> reaches at least one
 * rendered shape without being blocked by an explicit paint on an ancestor
 * or the shape itself
 */
function inheritsRootPaint(
    element: XMLElement,
    property: PaintProperty,
    rules: ReadonlyArray<StyleRule>,
    byId: ReadonlyMap<string, XMLElement>,
    isRoot: boolean,
    seen: ReadonlySet<XMLElement> = new Set(),
    viaUse = false,
): boolean {
    if (!isRoot && !viaUse && NON_RENDERED.has(element.name)) return false;
    if (setsOwnPaint(element, property, rules, isRoot)) return false;
    if (!isRoot && element.name === 'use') {
        const href = (
            element.attributes.get('href') ??
            element.attributes.get('xlink:href') ??
            ''
        ).trim();
        if (!href.startsWith('#')) return false;
        const target = byId.get(href.slice(1));
        if (target == null || seen.has(target)) return false;
        const nextSeen = new Set(seen);
        nextSeen.add(target);
        return inheritsRootPaint(target, property, rules, byId, false, nextSeen, true);
    }
    if (
        !isRoot &&
        STROKE_SHAPES.has(element.name) &&
        (property === 'stroke' || element.name !== 'line')
    ) {
        return true;
    }
    return element.children.some(
        (child) =>
            child.type === 'element' &&
            inheritsRootPaint(child, property, rules, byId, false, seen),
    );
}

// Where currentColor paints, read from the parsed tree, so comments are gone
// and entities decoded: as a token in an attribute’s value (a fill, or a
// url() with it as the fallback), or in CSS, in a style attribute or a
// <style> element. Text, and attributes that name or describe an element,
// don’t count. When skipRootPaint is true, root fill/stroke attributes are
// skipped because {...props} overrides them directly.
function paintsWithCurrentColor(element: XMLElement, skipRootPaint = false): boolean {
    for (const [name, value] of element.attributes) {
        if (isLabel(name)) continue;
        if (skipRootPaint && (name === 'fill' || name === 'stroke')) continue;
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
