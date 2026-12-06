// Highlights TSX as the editor does, without an editor: Lezer’s JavaScript
// parser and @lezer/highlight’s classHighlighter, which tags each token with
// tok-* classes (styled in code.css). The build runs it over precompiled
// output, so that output is coloured in the prerendered HTML; the browser
// runs it from the editor’s chunk, which already holds both packages.
import { classHighlighter, highlightCode } from '@lezer/highlight';
import { parser } from '@lezer/javascript';

/** a run of text and its classes (empty for plain text) */
export type Segment = readonly [text: string, classes: string];

const tsxParser = parser.configure({ dialect: 'jsx ts' });

export function highlight(code: string): Array<Segment> {
    const segments: Array<Segment> = [];
    const push = (text: string, classes: string) => {
        const last = segments.at(-1);
        // plain runs merge, so line breaks don’t each make a node
        if (last != null && last[1] === '' && classes === '') {
            segments[segments.length - 1] = [last[0] + text, ''];
        } else {
            segments.push([text, classes]);
        }
    };
    highlightCode(code, tsxParser.parse(code), classHighlighter, push, () =>
        push('\n', ''),
    );
    return segments;
}
