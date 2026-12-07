// Prints a small JSX tree as idiomatic, formatted source: the code view’s
// output, and the starting point “Edit code” forks from. It follows the
// repo’s formatter settings (4-space indents, single quotes, a 90-column
// line), so generated code looks like code written here.
import type { JsonValue } from '@acusti/uikit-stage';

export type JSXElement = {
    children?: ReadonlyArray<JSXNode>;
    name: string;
    /** printed in this order */
    props?: ReadonlyArray<readonly [string, JSXPropValue]>;
};

/**
 * A component’s module beyond its JSX: more imports, and statements before
 * its return (state, say) that the JSX’s expressions read
 */
export type JSXModule = {
    element: JSXElement;
    imports?: ReadonlyArray<ModuleImport>;
    statements?: ReadonlyArray<string>;
};

export type JSXNode = JSXElement | JSXExpression | string;

export type ModuleImport = {
    /** the export to import, or 'default' */
    exportName: string;
    /** the local name, which the JSX uses */
    localName: string;
    source: string;
};

/**
 * a prop value: JSON, `true` printed as a bare attribute, or an expression
 * printed as is
 */
export type JSXPropValue = JsonValue | JSXExpression;

/** code printed as written, in braces: a handler, or a read of state */
export class JSXExpression {
    readonly code: string;
    constructor(code: string) {
        this.code = code;
    }
}

export const INDENT = '    ';
export const PRINT_WIDTH = 90;

const IDENTIFIER_PATTERN = /^[$A-Z_a-z][\w$]*$/;

/**
 * A string as a JavaScript literal: single-quoted, unless it holds more
 * single quotes than double quotes, as oxfmt chooses
 */
export function printString(value: string) {
    const singles = value.split("'").length - 1;
    const doubles = value.split('"').length - 1;
    const quote = singles > doubles ? '"' : "'";
    const escaped = value.replace(/[\\'"\n\r\t\u2028\u2029]/g, (character) => {
        switch (character) {
            case '\n':
                return String.raw`\n`;
            case '\r':
                return String.raw`\r`;
            case '\t':
                return String.raw`\t`;
            case '\u2028':
                return String.raw`\u2028`;
            case '\u2029':
                return String.raw`\u2029`;
            case "'":
            case '"':
                return character === quote ? `\\${character}` : character;
            default:
                return `\\${character}`;
        }
    });
    return `${quote}${escaped}${quote}`;
}

function printKey(key: string) {
    // a literal __proto__ key sets the prototype instead of an own property
    if (key === '__proto__') return `['__proto__']`;
    return IDENTIFIER_PATTERN.test(key) ? key : printString(key);
}

/**
 * A JSON value as a JavaScript expression: on one line if it fits in the
 * width left, else with one entry per line
 */
export function printValue(value: JsonValue, indent = '', width = PRINT_WIDTH): string {
    if (value === null) return 'null';
    if (typeof value === 'string') return printString(value);
    if (typeof value === 'number') return Object.is(value, -0) ? '0' : String(value);
    if (typeof value === 'boolean') return String(value);

    const isArray = Array.isArray(value);
    const entries: Array<[string | null, JsonValue]> = isArray
        ? value.map((item) => [null, item])
        : Object.entries(value);
    if (entries.length === 0) return isArray ? '[]' : '{}';

    const [open, close] = isArray ? ['[', ']'] : ['{ ', ' }'];
    const print = ([key, item]: [string | null, JsonValue], innerIndent: string) =>
        (key == null ? '' : `${printKey(key)}: `) + printValue(item, innerIndent, width);
    const inline = `${open}${entries.map((entry) => print(entry, indent)).join(', ')}${close}`;
    if (!inline.includes('\n') && indent.length + inline.length <= width) return inline;

    const innerIndent = indent + INDENT;
    const lines = entries.map((entry) => `${innerIndent}${print(entry, innerIndent)},`);
    return `${open.trim()}\n${lines.join('\n')}\n${indent}${close.trim()}`;
}

function printProp([name, value]: readonly [string, JSXPropValue], indent: string) {
    if (value === true) return name;
    if (value instanceof JSXExpression) return `${name}={${value.code}}`;
    // a string prints as a JSX attribute string unless it needs an escape,
    // which an attribute string can’t hold, or has an & that JSX would read
    // as the start of an entity (&amp; would print as &)
    if (typeof value === 'string' && !/["&\\\n\r\t]/.test(value)) {
        return `${name}="${value}"`;
    }
    // an object literal inside the braces prints as {{ … }}
    return `${name}={${printValue(value, indent)}}`;
}

// JSX text can’t hold these, and loses whitespace at its ends
// (& included: JSX decodes entities in text, so &amp; would print as &)
function needsExpression(text: string) {
    return /[&{}<>]/.test(text) || text.trim() !== text || text.includes('\n');
}

function printChild(child: JSXNode, indent: string): string {
    if (child instanceof JSXExpression) return `${indent}{${child.code}}`;
    if (typeof child !== 'string') return printElement(child, indent);
    return `${indent}${needsExpression(child) ? `{${printString(child)}}` : child}`;
}

/** an element, its first line indented by indent */
export function printElement(element: JSXElement, indent = ''): string {
    const props = element.props ?? [];
    const children = element.children ?? [];
    const innerIndent = indent + INDENT;

    const inlineProps = props.map((prop) => ` ${printProp(prop, indent)}`).join('');
    const close = children.length === 0 ? ' />' : '>';
    let openingTag = `${indent}<${element.name}${inlineProps}${close}`;
    if (openingTag.includes('\n') || openingTag.length > PRINT_WIDTH) {
        const lines = props.map(
            (prop) => `${innerIndent}${printProp(prop, innerIndent)}`,
        );
        openingTag = `${indent}<${element.name}\n${lines.join('\n')}\n${indent}${close.trim()}`;
    }
    if (children.length === 0) return openingTag;

    // a single short text or expression child stays on the tag’s line
    const [onlyChild] = children;
    if (
        children.length === 1 &&
        (typeof onlyChild === 'string' || onlyChild instanceof JSXExpression)
    ) {
        const line = `${openingTag}${printChild(onlyChild, '')}</${element.name}>`;
        if (!line.includes('\n') && line.length <= PRINT_WIDTH) return line;
    }
    const body = children.map((child) => printChild(child, innerIndent)).join('\n');
    return `${openingTag}\n${body}\n${indent}</${element.name}>`;
}

/**
 * A module that renders the element from a component named Example: what
 * the code view shows, ready to paste into an app
 */
export function printModule(
    element: JSXElement,
    imports: ReadonlyArray<ModuleImport>,
    statements: ReadonlyArray<string> = [],
) {
    const importLines = imports.map(({ exportName, localName, source }) => {
        if (exportName === 'default') return `import ${localName} from '${source}';`;
        const specifier =
            exportName === localName ? localName : `${exportName} as ${localName}`;
        return `import { ${specifier} } from '${source}';`;
    });
    // on the return line if it fits there, measured as it prints, else in
    // parentheses on lines of its own, as oxfmt does
    const oneLine = `${INDENT}return ${printElement(element)};`;
    const body =
        !oneLine.includes('\n') && oneLine.length <= PRINT_WIDTH
            ? oneLine
            : `${INDENT}return (\n${printElement(element, INDENT.repeat(2))}\n${INDENT});`;
    return [
        ...importLines,
        '',
        'export default function Example() {',
        // each line of a statement, which may span several, indented once
        ...statements.flatMap((statement) =>
            statement.split('\n').map((line) => `${INDENT}${line}`),
        ),
        body,
        '}',
        '',
    ].join('\n');
}
