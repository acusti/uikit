import { describe, expect, it } from 'vitest';

import { highlightXML } from './highlight.js';

// the classes the highlighter gave a run of text, for each time it appears
const classesOf = (code: string, text: string) =>
    highlightXML(code)
        .filter(([run]) => run === text)
        .map(([, classes]) => classes);

describe('highlightXML', () => {
    it('keeps every character, in order', () => {
        const code =
            '<?xml version="1.0"?>\n<!-- a -->\n<svg a="1"><style>.a{fill:red}</style>&amp;</svg>';
        expect(
            highlightXML(code)
                .map(([run]) => run)
                .join(''),
        ).toBe(code);
    });

    it('highlights a <style>’s CSS as CSS, bare or in CDATA', () => {
        for (const code of [
            '<svg><style>.a{fill:currentColor}</style></svg>',
            '<svg><style><![CDATA[.a{fill:currentColor}]]></style></svg>',
        ]) {
            expect(classesOf(code, 'fill')).toEqual(['tok-propertyName']);
        }
    });

    it('leaves the text of other elements as text', () => {
        expect(classesOf('<svg><title>fill:red</title></svg>', 'fill:red')).toEqual(['']);
    });
});
