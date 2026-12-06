import { describe, expect, it } from 'vitest';

import { highlight } from './highlight.js';

describe('highlight', () => {
    it('tags TSX tokens with the classes the editor uses, keeping the text', () => {
        const code =
            "import { c as _c } from 'react/compiler-runtime';\nconst a: number = 1;\nexport default () => <p>{a}</p>;\n";
        const segments = highlight(code);
        expect(segments.map(([text]) => text).join('')).toBe(code);
        expect(segments).toContainEqual(['import', 'tok-keyword']);
        expect(segments).toContainEqual(["'react/compiler-runtime'", 'tok-string']);
        expect(segments).toContainEqual(['number', 'tok-typeName']);
        expect(segments).toContainEqual(['p', 'tok-typeName']);
    });
});
