import { describe, expect, it } from 'vitest';

import { highlightCSS, highlightHTML } from './highlightMarkup.js';

describe('highlightCSS', () => {
    it('tags CSS tokens, keeping the text', () => {
        const code = '/* a card */\n[data-x] .card {\n    color: var(--ink);\n}\n';
        const segments = highlightCSS(code);
        expect(segments.map(([text]) => text).join('')).toBe(code);
        expect(segments).toContainEqual(['/* a card */', 'tok-comment']);
        expect(segments).toContainEqual(['card', 'tok-className']);
    });
});

describe('highlightHTML', () => {
    it('tags a <style> and highlights its text as CSS', () => {
        const code = '<style data-href="a.css">.card{color:red}</style>';
        const segments = highlightHTML(code);
        expect(segments.map(([text]) => text).join('')).toBe(code);
        expect(segments).toContainEqual(['style', 'tok-typeName']);
        expect(segments).toContainEqual(['"a.css"', 'tok-string']);
        // the nested CSS, not one run of plain text
        expect(segments).toContainEqual(['card', 'tok-className']);
    });
});
