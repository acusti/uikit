// Highlights the code a Playground prints, in the main bundle: a small lexer
// for the TSX the printer writes (imports, a function component, const
// statements, JSX with attribute strings and {expressions}). It isn’t a
// general TSX lexer, and it emits only some of the tok-* classes Lezer’s
// classHighlighter gives, each on the tokens Lezer gives it: the ones
// code.css colours that printed code produces (tok-keyword, tok-bool,
// tok-string and tok-typeName), plus tok-string2, so an escape comes out of
// its string’s colour as it does in the editor, and tok-number, which
// nothing colours yet. Colouring another class in code.css means teaching
// this lexer, and its test, that class too. The editor (lazy, with the real
// parser) takes over for code a visitor writes.
import type { Segment } from '../Highlighted.js';

const KEYWORDS = new Set([
    'as',
    'const',
    'default',
    'export',
    'from',
    'function',
    'import',
    'let',
    'new',
    // Lezer tags null a keyword (classHighlighter has no class for null)
    'null',
    'return',
    'typeof',
    'var',
]);

const BOOLEANS = new Set(['false', 'true']);

// an escape in a string, which Lezer tags tok-string2: printString writes
// \n, \r, \t, \', \", \\ and \u2028/\u2029
const ESCAPE = /(\\(?:u[\dA-Fa-f]{4}|.))/;

/**
 * where the lexer is: script (top level, or inside a JSX {expression}, with
 * its open braces counted), a type argument list, a JSX tag, or the
 * children between an element’s tags
 */
type Frame =
    | { braces: number; kind: 'script' }
    | { closing: boolean; kind: 'tag' }
    | { depth: number; kind: 'type' }
    | { kind: 'children' };

const IDENTIFIER = /[A-Za-z_$][\w$]*/y;
const JSX_NAME = /[A-Za-z_$][\w$.:-]*/y;
const NUMBER = /\d+(?:\.\d+)?(?:e[+-]?\d+)?/iy;
const SPACE = /\s+/y;
const STRING = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/y;

export function tokenize(code: string): Array<Segment> {
    const segments: Array<Segment> = [];
    const push = (text: string, classes = '') => {
        const last = segments.at(-1);
        if (last != null && last[1] === classes) {
            segments[segments.length - 1] = [last[0] + text, classes];
        } else {
            segments.push([text, classes]);
        }
    };

    const stack: Array<Frame> = [{ braces: 0, kind: 'script' }];
    // the last significant script token, to tell a JSX < from a type’s or a
    // comparison’s: JSX follows an operator, a keyword or an open bracket
    let previous = '';
    let index = 0;

    while (index < code.length) {
        const frame = stack.at(-1)!;
        const character = code[index];

        if (frame.kind === 'children') {
            if (character === '<') {
                const closing = code[index + 1] === '/';
                push(closing ? '</' : '<');
                index += closing ? 2 : 1;
                stack.push({ closing, kind: 'tag' });
                const name = match(JSX_NAME, code, index);
                if (name != null) {
                    push(name, 'tok-typeName');
                    index += name.length;
                }
            } else if (character === '{') {
                push('{');
                index++;
                stack.push({ braces: 0, kind: 'script' });
                previous = '{';
            } else {
                // text up to the next tag or expression is plain
                let end = index;
                while (end < code.length && code[end] !== '<' && code[end] !== '{') end++;
                push(code.slice(index, end));
                index = end;
            }
            continue;
        }

        const space = match(SPACE, code, index);
        if (space != null) {
            push(space);
            index += space.length;
            continue;
        }

        if (frame.kind === 'tag') {
            if (character === '>' || code.startsWith('/>', index)) {
                const selfClosing = character === '/';
                push(selfClosing ? '/>' : '>');
                index += selfClosing ? 2 : 1;
                stack.pop();
                // an opening tag’s children follow; a closing tag ends them
                if (frame.closing) stack.pop();
                else if (!selfClosing) stack.push({ kind: 'children' });
                previous = ')';
            } else if (character === '{') {
                push('{');
                index++;
                stack.push({ braces: 0, kind: 'script' });
                previous = '{';
            } else {
                const string = match(STRING, code, index);
                const name = string ?? match(JSX_NAME, code, index) ?? character;
                push(name, string == null ? '' : 'tok-string');
                index += name.length;
            }
            continue;
        }

        const string = match(STRING, code, index);
        if (string != null) {
            // split keeps each escape at an odd position (only a script
            // string has any: printProp writes a value that needs one as an
            // {expression}, never as a JSX attribute string)
            string.split(ESCAPE).forEach((part, position) => {
                if (part !== '') {
                    push(part, position % 2 === 1 ? 'tok-string2' : 'tok-string');
                }
            });
            index += string.length;
            previous = 'value';
            continue;
        }

        const identifier = match(IDENTIFIER, code, index);
        if (identifier != null) {
            index += identifier.length;
            const isProperty =
                previous === '.' || match(/\s*:(?!:)/y, code, index) != null;
            let classes = '';
            if (frame.kind === 'type') {
                if (!isProperty) classes = 'tok-typeName';
            } else if (!isProperty && BOOLEANS.has(identifier)) {
                classes = 'tok-bool';
            } else if (!isProperty && KEYWORDS.has(identifier)) {
                classes = 'tok-keyword';
            }
            push(identifier, classes);
            // null is a value, though Lezer tags it a keyword
            previous =
                classes === 'tok-keyword' && identifier !== 'null' ? identifier : 'value';
            continue;
        }

        const number = match(NUMBER, code, index);
        if (number != null) {
            push(number, 'tok-number');
            index += number.length;
            previous = 'value';
            continue;
        }

        if (character === '<') {
            if (frame.kind === 'type') {
                frame.depth++;
            } else if (previous === 'value' || previous === ')') {
                // after a name: a type argument list, as in useState<string>()
                stack.push({ depth: 1, kind: 'type' });
            } else {
                push('<');
                index++;
                stack.push({ closing: false, kind: 'tag' });
                const name = match(JSX_NAME, code, index);
                if (name != null) {
                    push(name, 'tok-typeName');
                    index += name.length;
                }
                continue;
            }
        } else if (character === '>' && frame.kind === 'type') {
            frame.depth--;
            if (frame.depth === 0) stack.pop();
        } else if (character === '{' && frame.kind === 'script') {
            frame.braces++;
        } else if (character === '}' && frame.kind === 'script') {
            if (frame.braces === 0 && stack.length > 1) {
                // the end of a JSX {expression}
                stack.pop();
                push('}');
                index++;
                continue;
            }
            frame.braces--;
        }
        push(character);
        index++;
        previous = character === ')' || character === ']' ? ')' : character;
    }
    return segments;
}

function match(pattern: RegExp, code: string, index: number) {
    pattern.lastIndex = index;
    return pattern.exec(code)?.[0];
}
