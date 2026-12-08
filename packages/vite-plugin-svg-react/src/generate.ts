import { getErrorMessage } from './errors.js';
import {
    ATTRIBUTE_MAPPINGS,
    ELEMENT_ATTRIBUTE_MAPPINGS,
    TAG_NAME_MAPPINGS,
} from './mappings.js';
import { parseSVG, type XMLElement, type XMLText } from './parse.js';

// The options this plugin supports: a deliberately small subset of svgr’s
// Config, limited to options that shape the generated <svg> element itself.
// Their semantics match what @svgr/core did for the same options; the module
// wrapper (typed, default-export, props spread at the end) is fixed.
export type ComponentOptions = {
    /** Keep width/height on the root <svg> (default: true); false removes them and wins over `icon`. */
    dimensions?: boolean;
    /** Set width/height to 1em (true) or the given value (default: false). */
    icon?: boolean | number | string;
    /** Extra props for the root <svg>; `{expression}` values are inserted verbatim. */
    svgProps?: Record<string, string>;
};

// runtime mirror of the ComponentOptions keys, used to reject options this
// plugin doesn’t support instead of silently ignoring them; the satisfies
// clause makes tsc fail if the two ever drift apart
const componentOptionNames = {
    dimensions: true,
    icon: true,
    svgProps: true,
} satisfies Record<keyof Required<ComponentOptions>, true>;

export const COMPONENT_OPTION_NAMES: ReadonlySet<string> = new Set(
    Object.keys(componentOptionNames),
);

// An svgProps value wrapped in braces is inserted into the JSX verbatim as
// an expression container; anything else is emitted as a quoted string.
const isExpressionValue = (value: string) => value.startsWith('{') && value.endsWith('}');

// Whether the leading brace closes only at the final one, i.e. the value is a
// single expression container rather than `{a} {b}` or `{props.width}}`.
// Braces inside quoted strings don’t count, so `{t("}")}` stays balanced.
//
// Deliberately a scanner and not a tokenizer: an unmatched brace inside a
// regex literal or a comment reads as unbalanced here. Letting those through
// unvalidated would mean a truncated expression that happens to contain a
// slash (`{props.width / 2`) passes and then dies inside oxc blaming the SVG
// — the failure this check exists to prevent. A rejection names the config
// value that caused it; the miss it would trade for does not, so this errs
// toward rejecting. Regexes and comments in an svgProps value are the
// theoretical case; a typo’d expression is the one people actually hit.
const isBalancedExpression = (value: string) => {
    let depth = 0;
    let escaped = false;
    let quote = '';
    for (let index = 0; index < value.length; index += 1) {
        const character = value[index];
        if (escaped) {
            escaped = false;
        } else if (character === '\\') {
            escaped = true;
        } else if (quote !== '') {
            if (character === quote) quote = '';
        } else if (character === '"' || character === "'" || character === '`') {
            quote = character;
        } else if (character === '{') {
            depth += 1;
        } else if (character === '}') {
            depth -= 1;
            // closing early means the rest sits outside the container
            if (depth === 0) return index === value.length - 1;
        }
    }
    return false;
};

// Report the first option that would produce silently wrong output or invalid
// JSX, or null if the options are usable. TypeScript catches these on an
// object literal, but a plain-JS vite.config gets no diagnostic at all — and
// svgProps names and expression values reach the generated module verbatim,
// so a malformed one would otherwise surface as an oxc parse error blamed on
// the SVG file rather than on the config that caused it.
export const getComponentOptionsError = (options: ComponentOptions): null | string => {
    // only undefined counts as “not provided”: an explicit null means the
    // config meant something by it, and every option silently ignores it
    // (icon: null is the loud one — it renders as width="null")
    const { dimensions, icon, svgProps } = options;
    if (dimensions !== undefined && typeof dimensions !== 'boolean') {
        return 'dimensions must be a boolean';
    }
    if (
        icon !== undefined &&
        typeof icon !== 'boolean' &&
        typeof icon !== 'number' &&
        typeof icon !== 'string'
    ) {
        return 'icon must be a boolean, number, or string';
    }
    if (svgProps === undefined) return null;
    if (typeof svgProps !== 'object' || svgProps === null || Array.isArray(svgProps)) {
        return 'svgProps must be an object';
    }
    for (const [name, value] of Object.entries(svgProps)) {
        if (!SVG_PROP_NAME_REGEX.test(name)) {
            return `svgProps name ${JSON.stringify(name)} isn’t a valid JSX attribute name`;
        }
        if (typeof value !== 'string') {
            return `svgProps.${name} must be a string`;
        }
        // a leading brace means an expression was intended, which is wider
        // than the both-ends rule isExpressionValue emits on: `{props.width`
        // would otherwise pass as a literal string and render as one. A
        // trailing brace alone doesn’t qualify — `d="M0 0}"` is a fine string
        // value. Brace balance only: the expression’s own syntax is the JSX
        // compiler’s to judge, and by then the message names the config value.
        if (value.startsWith('{') && !isBalancedExpression(value)) {
            return `svgProps.${name} value ${JSON.stringify(value)} isn’t a balanced {expression}`;
        }
    }
    return null;
};

// React DOM props it reads by truthiness: set when the prop is truthy,
// unset when it isn’t — and "" isn’t, so the empty value that `<svg hidden>`
// reads as would drop the attribute from the rendered element. Most are the
// names React DOM 19 renders by truthiness in setProp (react-dom-client) and
// pushAttribute (react-dom-server, the only one that writes autoFocus), and
// it does so whatever the element: hidden on an SVG element as much as
// disabled on HTML inside <foreignObject>. defaultChecked and selected are
// form state, read by truthiness in initInput and the option case instead;
// an <input>’s checked arrives as defaultChecked, via the mappings. Browsers
// don’t act on hidden or inert on SVG elements, but a stylesheet’s [hidden]
// rule (normalize.css, Tailwind’s preflight) and selectors do.
const BOOLEAN_PROP_NAMES: ReadonlySet<string> = new Set([
    'allowFullScreen',
    'async',
    'autoFocus',
    'autoPlay',
    'controls',
    'credentialless',
    'default',
    'defaultChecked',
    'defer',
    'disabled',
    'disablePictureInPicture',
    'disableRemotePlayback',
    'formNoValidate',
    'hidden',
    'inert',
    'itemScope',
    'loop',
    'multiple',
    'muted',
    'noModule',
    'noValidate',
    'open',
    'playsInline',
    'readOnly',
    'required',
    'reversed',
    'scoped',
    'seamless',
    'selected',
]);
const IDENTIFIER_REGEX = /^[A-Za-z_$][\w$]*$/;
// lowercase-initial (intrinsic) JSX element names: JSX resolves these as
// string tags; dashes and underscores are allowed after the first character
// (custom elements inside <foreignObject>, generated XML names)
const INTRINSIC_TAG_REGEX = /^[a-z][\w-]*$/;
// What a JSX attribute name can be: identifier characters and dashes, with
// an optional namespace prefix (data-*, aria-*, inkscape:label). Attribute
// names are emitted verbatim, so anything outside this set could close the
// tag or start an expression and would become code in the generated module.
const JSX_ATTRIBUTE_NAME_REGEX =
    /^[\p{ID_Start}_$][\p{ID_Continue}$-]*(?::[\p{ID_Start}_$][\p{ID_Continue}$-]*)?$/u;
const KEBAB_REGEX = /[A-ZÀ-ÖØ-Þ]/g;
const MS_PREFIX_REGEX = /^-ms-/;
// tabs, newlines, and exotic line separators collapse to a single space in
// attribute values (regular spaces are preserved as-is)
const SPACES_REGEX = /[\t\n\r\u0085\u2028\u2029]+/g;
// svgProps names are emitted as JSX attribute names verbatim, so they have
// to be spellable as one: an identifier-ish head plus dashes for data-*/aria-*
const SVG_PROP_NAME_REGEX = /^[A-Za-z_][\w-]*$/;
// elements whose character data is rendered text, so whitespace between their
// children is content rather than source formatting
const TEXT_CONTENT_ELEMENTS = new Set(['altGlyph', 'text', 'textPath', 'tref', 'tspan']);
const WHITESPACE_ONLY_REGEX = /^\s+$/;

// # Name and value conversion

// Values read from the SVG also get XML attribute-value normalization, which
// turns tabs, newlines, and exotic line separators into spaces before the
// value ever reaches a consumer.
const escapeAttributeValue = (value: string) =>
    escapeJSXAttributeValue(value.replace(SPACES_REGEX, ' '));

// Escape a value for a double-quoted JSX attribute: only `&` and `"` can end
// the value or open an entity, so everything else stays literal. svgProps
// values use this directly — they come from the vite config, where no XML
// normalization applies and the caller’s string should survive verbatim.
const escapeJSXAttributeValue = (value: string) =>
    value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

const hyphenToCamelCase = (name: string) =>
    name.replace(/-(.)/g, (_, character: string) => character.toUpperCase());

// Whether emitting the value as a number would render identically to the
// string. Round-tripping is the whole test: `24` does, so `width={24}` is
// free; `001`, `0x10`, and `1e5` don't, and converting them would change what
// the attribute renders — which matters for `id`, `class`, and `data-*`,
// where the value is an identifier rather than a quantity.
const isNumericValue = (value: string) => {
    const trimmed = value.trim();
    if (trimmed === '') return false;
    const parsed = Number(trimmed);
    return !Number.isNaN(parsed) && String(parsed) === trimmed;
};

const kebabCase = (name: string) =>
    name.replace(KEBAB_REGEX, (match) => `-${match.toLowerCase()}`);

// names come from the SVG, so the mapping tables are searched by own keys
// only: `constructor` and `__proto__` would otherwise resolve to inherited
// Object members
const lookup = <Value>(
    table: Record<string, undefined | Value> | undefined,
    key: string,
): undefined | Value =>
    table != null && Object.hasOwn(table, key) ? table[key] : undefined;

// Convert an SVG attribute name to its React prop name: mapped names (e.g.
// stroke-width → strokeWidth, class → className, xlink:href → xlinkHref) come
// from the reference tables, aria-*/data-* attributes pass through in
// kebab-case, and anything else passes through unchanged.
const toPropName = (name: string, elementName: string) => {
    const lowerCaseName = name.toLowerCase();
    const mappedName =
        lookup(lookup(ELEMENT_ATTRIBUTE_MAPPINGS, elementName), lowerCaseName) ??
        lookup(ATTRIBUTE_MAPPINGS, lowerCaseName);
    if (mappedName != null) return mappedName;
    const kebabName = kebabCase(name);
    if (kebabName.startsWith('aria-')) {
        const [aria, ...rest] = kebabName.split('-');
        return `${aria}-${rest.join('').toLowerCase()}`;
    }
    if (kebabName.startsWith('data-')) return kebabName;
    return name;
};

// Split a style string into declarations at semicolons, ignoring semicolons
// inside quotes or parentheses (e.g. url(data:image/png;base64,…)) and
// honoring backslash escapes inside quoted strings. Comments are removed
// rather than skipped over: a semicolon inside one isn’t a boundary, and
// leaving the comment in the value would emit CSS the browser discards.
//
// Only outside parentheses, where a comment is both plausible and the only
// thing that can break the split — inside them a semicolon is already not a
// boundary, so treating `/*` as a comment there could only misread an
// unquoted url() that happens to contain one.
const splitStyleDeclarations = (style: string) => {
    const declarations: Array<string> = [];
    let current = '';
    let depth = 0;
    let escaped = false;
    let quote = '';
    for (let index = 0; index < style.length; index += 1) {
        const character = style[index];
        if (escaped) {
            escaped = false;
        } else if (character === '\\') {
            escaped = true;
        } else if (quote !== '') {
            if (character === quote) quote = '';
        } else if (character === '"' || character === "'") {
            quote = character;
        } else if (depth === 0 && style.startsWith('/*', index)) {
            const end = style.indexOf('*/', index + 2);
            // an unterminated comment runs to the end, as CSS says it does
            index = end === -1 ? style.length : end + 1;
            // a comment separates tokens, so it leaves a space behind rather
            // than closing the gap: `1px/*c*/2px` is two values, not "1px2px"
            current += ' ';
            continue;
        } else if (character === '(') {
            depth += 1;
        } else if (character === ')') {
            if (depth > 0) depth -= 1;
        } else if (character === ';' && depth === 0) {
            declarations.push(current);
            current = '';
            continue;
        }
        current += character;
    }
    declarations.push(current);
    return declarations;
};

// Convert a style="…" string to a JSX style object literal, e.g.
// style="fill: red; stroke-width: 2" → {{ fill: "red", strokeWidth: 2 }}.
// Values with units stay strings: React only auto-appends px to properties
// outside its unitless list, so converting "20px" to 20 would corrupt
// unitless properties (line-height) and custom properties (--*).
const toStyleObject = (style: string) => {
    const properties: Array<string> = [];
    for (const declaration of splitStyleDeclarations(style)) {
        const trimmed = declaration.trim();
        const firstColon = trimmed.indexOf(':');
        if (firstColon <= 0) continue;
        const name = trimmed.slice(0, firstColon).trim();
        const value = trimmed.slice(firstColon + 1).trim();
        let key = '';
        if (name.startsWith('--')) {
            // custom properties keep their literal name
            key = JSON.stringify(name);
        } else {
            key = hyphenToCamelCase(name.toLowerCase().replace(MS_PREFIX_REGEX, 'ms-'));
            if (!IDENTIFIER_REGEX.test(key)) key = JSON.stringify(key);
        }
        const formattedValue = isNumericValue(value)
            ? String(Number(value))
            : JSON.stringify(value);
        properties.push(`${key}: ${formattedValue}`);
    }
    if (properties.length === 0) return '{}';
    return `{ ${properties.join(', ')} }`;
};

// # JSX emission

const toJSXAttribute = (name: string, value: string, elementName: string) => {
    const propName = toPropName(name, elementName);
    // The parser reads names more loosely than JSX does (`a{...(code)}b`).
    // `__proto__` is valid JSX, but as a key of the props object literal the
    // JSX compiles to, it sets the prototype instead of a prop, so the
    // attribute would vanish.
    if (propName === '__proto__' || !JSX_ATTRIBUTE_NAME_REGEX.test(propName)) {
        throw new Error(`${JSON.stringify(name)} isn’t a valid attribute name`);
    }
    if (propName === 'style') return `style={${toStyleObject(value)}}`;
    const isBooleanProp = BOOLEAN_PROP_NAMES.has(propName);
    if (isBooleanProp && value === '') return `${propName}={true}`;
    // any other value of a boolean prop stays a string, numeric ones
    // included: React renders a non-empty string as present, as HTML does,
    // but hidden={0} is falsy. hidden="false" is present too, and React’s
    // dev warning that the browser reads it as true points at the source.
    if (!isBooleanProp && isNumericValue(value)) {
        return `${propName}={${Number(value)}}`;
    }
    return `${propName}="${escapeAttributeValue(value)}"`;
};

const toJSXElement = (
    element: XMLElement,
    trailingAttributes?: Array<string>,
): string => {
    // like the reference, tag names are looked up as written (attribute
    // names, by contrast, are lowercased before their table lookup)
    const name = lookup(TAG_NAME_MAPPINGS, element.name) ?? element.name;
    // namespaced names compile to string tags, but React renders them as
    // unknown elements (an svg:rect is not a rect), so reject them with an
    // accurate message instead of emitting markup that renders wrong
    if (name.includes(':')) {
        throw new Error(`namespaced element names aren’t supported (<${element.name}>)`);
    }
    // JSX treats capitalized or dotted names as component references, so a
    // name that isn’t a valid intrinsic (lowercase-initial) element must
    // fail the build here instead of compiling into a runtime ReferenceError
    if (!INTRINSIC_TAG_REGEX.test(name)) {
        throw new Error(`<${element.name}> is not a valid SVG element name`);
    }
    const attributes: Array<string> = [];
    for (const [attributeName, value] of element.attributes) {
        attributes.push(toJSXAttribute(attributeName, value, element.name));
    }
    if (trailingAttributes) attributes.push(...trailingAttributes);
    const attributesText = attributes.length ? ` ${attributes.join(' ')}` : '';
    let children = '';
    for (const child of element.children) {
        children +=
            child.type === 'text'
                ? toJSXText(child, TEXT_CONTENT_ELEMENTS.has(name))
                : toJSXElement(child);
    }
    if (children === '') return `<${name}${attributesText} />`;
    return `<${name}${attributesText}>${children}</${name}>`;
};

// Text becomes a string-literal expression container ({"…"}) so that braces,
// quotes, and backslashes in the source text can’t break the JSX.
//
// Whitespace-only nodes are formatting noise between shapes, but inside a
// text-content element they are content: dropping the space in
// `<tspan>A</tspan> <tspan>B</tspan>` renders “AB”. Transcribing it is enough
// — xml:space is the renderer’s to apply, and it strips or preserves the
// result according to the mode in effect, which svgr never gave it the
// chance to do.
const toJSXText = (text: XMLText, keepWhitespace = false) => {
    if (text.value === '') return '';
    if (!keepWhitespace && WHITESPACE_ONLY_REGEX.test(text.value)) return '';
    return `{${JSON.stringify(text.value)}}`;
};

// # Component module generation

// Derive the component’s identifier from the SVG’s file name the same way
// svgr did: Svg + PascalCase(basename), e.g. arrow-left.svg → SvgArrowLeft.
export const getComponentName = (filePath: string) => {
    const baseName = filePath.split(/[\\/]/).pop() ?? '';
    const fileName = baseName.replace(/\.[^.]*$/, '');
    const pascalCased = fileName
        .split(/[^0-9A-Za-z]+/)
        .filter(Boolean)
        .map((part) =>
            part.replace(
                /^([0-9]*)([A-Za-z])/,
                (_, digits: string, letter: string) => digits + letter.toUpperCase(),
            ),
        )
        .join('');
    return `Svg${pascalCased}`;
};

// Generate the component module (TSX) for an SVG source. The output matches
// the shape svgr produced by default: a typed arrow-function component named
// after the file that spreads its props onto the root <svg>, exported as the
// default export.
export function generateComponentModule(
    svg: string,
    filePath: string,
    options: ComponentOptions = {},
): string {
    const { dimensions, icon = false, svgProps } = options;

    const root = parseSVG(svg, filePath);

    if (dimensions === false) {
        root.attributes.delete('width');
        root.attributes.delete('height');
    } else if (icon !== false) {
        // Map.set preserves the position of existing width/height attributes
        // and appends missing ones, matching svgr’s icon behavior
        const size = icon === true ? '1em' : String(icon);
        root.attributes.set('width', size);
        root.attributes.set('height', size);
    }

    const trailing: Array<string> = [];
    if (svgProps) {
        for (const [name, value] of Object.entries(svgProps)) {
            // drop any root attribute the prop overrides: emitting both would
            // be a duplicate JSX attribute (a TS error, and only last-wins by
            // oxc's grace). svgr replaced the attribute in place; appending
            // instead keeps the same rendered result with unambiguous JSX.
            for (const attributeName of root.attributes.keys()) {
                if (toPropName(attributeName, root.name) === name) {
                    root.attributes.delete(attributeName);
                }
            }
            trailing.push(
                isExpressionValue(value)
                    ? `${name}=${value}`
                    : `${name}="${escapeJSXAttributeValue(value)}"`,
            );
        }
    }
    trailing.push('{...props}');

    let jsx = '';
    try {
        jsx = toJSXElement(root, trailing);
    } catch (error) {
        // prefix emitter errors with the source file, matching parseSVG’s
        // own diagnostics
        throw new Error(`Invalid SVG in ${filePath}: ${getErrorMessage(error)}`);
    }

    const componentName = getComponentName(filePath);
    return [
        `import type { SVGProps } from 'react';`,
        `const ${componentName} = (props: SVGProps<SVGSVGElement>) => ${jsx};`,
        `export default ${componentName};`,
        '',
    ].join('\n');
}
