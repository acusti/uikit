import { describe, expect, it } from 'vitest';

import {
    highlightSnippet,
    parseInline,
    parseReadmeUsage,
    slugifyHeading,
} from './readme-usage.mjs';

const BASE = 'https://github.com/acusti/uikit/tree/main/packages/demo';

describe('slugifyHeading', () => {
    it('matches GitHub heading anchors including underscores', () => {
        expect(slugifyHeading('API Reference')).toBe('api-reference');
        expect(slugifyHeading('Why Vite ≥ 8 only?')).toBe('why-vite-8-only');
        expect(slugifyHeading('`sortByBestMatch(options)`')).toBe(
            'sortbybestmatchoptions',
        );
        expect(slugifyHeading('foo_bar heading')).toBe('foo_bar-heading');
    });
});

describe('parseInline', () => {
    const context = (extra = {}) => ({
        anchors: new Set(['api-reference', 'caveats']),
        brokenAnchors: [],
        readmeBaseURL: BASE,
        refs: new Map([['vite', 'https://vite.dev']]),
        ...extra,
    });

    it('parses code, strong, inline links, and reference links', () => {
        const ctx = context();
        const nodes = parseInline(
            'Pass `value` with **strict** mode; see [Caveats](#caveats) and [Vite][].',
            ctx,
        );
        expect(nodes).toEqual([
            { kind: 'text', text: 'Pass ' },
            { kind: 'code', text: 'value' },
            { kind: 'text', text: ' with ' },
            { kind: 'strong', text: 'strict' },
            { kind: 'text', text: ' mode; see ' },
            { href: `${BASE}#caveats`, kind: 'link', text: 'Caveats' },
            { kind: 'text', text: ' and ' },
            { href: 'https://vite.dev', kind: 'link', text: 'Vite' },
            { kind: 'text', text: '.' },
        ]);
        expect(ctx.brokenAnchors).toEqual([]);
    });

    it('falls back to plain text on unclosed delimiters and unknown refs', () => {
        const ctx = context();
        const nodes = parseInline('Unclosed `code and **bold and [missing][nope]', ctx);
        expect(nodes).toEqual([
            { kind: 'text', text: 'Unclosed `code and **bold and [missing][nope]' },
        ]);
    });

    it('marks backtick-wrapped link labels as code links', () => {
        const ctx = context({ anchors: new Set(['item-types']) });
        expect(parseInline('Receives an [`Item`](#item-types).', ctx)).toEqual([
            { kind: 'text', text: 'Receives an ' },
            {
                href: `${BASE}#item-types`,
                isCode: true,
                kind: 'link',
                text: 'Item',
            },
            { kind: 'text', text: '.' },
        ]);
    });

    it('records broken relative anchor links', () => {
        const ctx = context();
        parseInline('See [Nowhere](#does-not-exist).', ctx);
        expect(ctx.brokenAnchors).toEqual(['#does-not-exist']);
    });

    it('resolves relative non-anchor links against readmeBaseURL and handles balanced parens', () => {
        const ctx = context();
        expect(
            parseInline(
                'Read [guide](./docs/guide.md) and [wiki](https://en.wikipedia.org/wiki/Foo_(bar)).',
                ctx,
            ),
        ).toEqual([
            { kind: 'text', text: 'Read ' },
            { href: `${BASE}/docs/guide.md`, kind: 'link', text: 'guide' },
            { kind: 'text', text: ' and ' },
            {
                href: 'https://en.wikipedia.org/wiki/Foo_(bar)',
                kind: 'link',
                text: 'wiki',
            },
            { kind: 'text', text: '.' },
        ]);
    });

    it('parses *em* emphasis and throws on raw HTML tags outside inline code', () => {
        const ctx = context();
        expect(parseInline('Only *client* builds, not `<span>`.', ctx)).toEqual([
            { kind: 'text', text: 'Only ' },
            { kind: 'em', text: 'client' },
            { kind: 'text', text: ' builds, not ' },
            { kind: 'code', text: '<span>' },
            { kind: 'text', text: '.' },
        ]);
        expect(() => parseInline('Bad <span>html</span>.', ctx)).toThrow(/raw HTML/);
        expect(() => parseInline('Visit <https://vite.dev>.', ctx)).toThrow(/autolink/);
        expect(() => parseInline('Visit <ftp://example.com>.', ctx)).toThrow(/autolink/);
        expect(() => parseInline('Mail <dev@example.com>.', ctx)).toThrow(/autolink/);
        expect(() => parseInline('Use _italic_ text.', ctx)).toThrow(/_emphasis_/);
        expect(() => parseInline('Use _snake_case_ text.', ctx)).toThrow(/_emphasis_/);
        expect(() => parseInline('Bold **`code`** here.', ctx)).toThrow(
            /nested formatting/,
        );
        expect(() => parseInline('Bold **outer *inner* text** here.', ctx)).toThrow(
            /nested formatting/,
        );
        expect(() => parseInline('Read [a](./a.md "Title").', ctx)).toThrow(/link title/);
        // snake_case identifiers (including inside **strong** / *em*) and underscores in code stay plain
        expect(
            parseInline('Keep **max_size**, *foo_bar*, and _x with `code_` intact.', ctx),
        ).toEqual([
            { kind: 'text', text: 'Keep ' },
            { kind: 'strong', text: 'max_size' },
            { kind: 'text', text: ', ' },
            { kind: 'em', text: 'foo_bar' },
            { kind: 'text', text: ', and _x with ' },
            { kind: 'code', text: 'code_' },
            { kind: 'text', text: ' intact.' },
        ]);
    });
});

describe('highlightSnippet', () => {
    it('highlights TSX code into tok-* segments', () => {
        const segments = highlightSnippet('const x = "hi";', 'tsx');
        expect(segments.some(([, cls]) => cls.includes('tok-keyword'))).toBe(true);
        expect(segments.some(([, cls]) => cls.includes('tok-string'))).toBe(true);
    });

    it('returns plain text for unknown languages', () => {
        expect(highlightSnippet('npm install foo', 'bash')).toEqual([
            ['npm install foo', ''],
        ]);
    });
});

describe('parseReadmeUsage', () => {
    it('extracts Quick Start blocks, key items, and API anchor', () => {
        const md = [
            '# @acusti/demo',
            '',
            '## Quick Start',
            '',
            'Wrap your app with [Vite][] and pass a sheet.',
            '',
            '````tsx',
            'const fence = "```json\\n{}\\n```";',
            '````',
            '',
            '### Key Options',
            '',
            "- **`prefix`** (string, default `''`): added before every href.",
            '  Continues on a second line. See [API Reference](#api-reference).',
            '- **`stripClientCSS`**: leaves CSS out of the client bundle.',
            '',
            '## API Reference',
            '',
            '[vite]:',
            '    https://vite.dev',
        ].join('\n');

        const usage = parseReadmeUsage(md, BASE);
        expect(usage.apiURL).toBe(`${BASE}#api-reference`);
        expect(usage.keyTitle).toBe('Key Options');
        expect(usage.blocks).toHaveLength(2);
        expect(usage.blocks[0]).toEqual({
            content: [
                { kind: 'text', text: 'Wrap your app with ' },
                { href: 'https://vite.dev', kind: 'link', text: 'Vite' },
                { kind: 'text', text: ' and pass a sheet.' },
            ],
            kind: 'paragraph',
        });
        expect(usage.blocks[1].kind).toBe('code');
        expect(usage.blocks[1].code).toBe('const fence = "```json\\n{}\\n```";');
        expect(usage.keyItems).toEqual([
            {
                description: [
                    {
                        kind: 'text',
                        text: 'added before every href. Continues on a second line. See ',
                    },
                    {
                        href: `${BASE}#api-reference`,
                        kind: 'link',
                        text: 'API Reference',
                    },
                    { kind: 'text', text: '.' },
                ],
                meta: "string, default ''",
                name: 'prefix',
            },
            {
                description: [
                    { kind: 'text', text: 'leaves CSS out of the client bundle.' },
                ],
                name: 'stripClientCSS',
            },
        ]);
    });

    it('falls back to #readme when no API heading exists', () => {
        const md = [
            '# @acusti/demo',
            '## Quick Start',
            '```ts',
            'demo();',
            '```',
            '### Key Exports',
            '- **`demo`**: runs the demo.',
        ].join('\n');

        expect(parseReadmeUsage(md, BASE).apiURL).toBe(`${BASE}#readme`);
    });

    it('handles nested parentheses in function type signatures', () => {
        const md = [
            '## Quick Start',
            '```ts',
            'demo();',
            '```',
            '### Key Props',
            '- **`onChange`** (`(value: string) => unknown`): called on change.',
        ].join('\n');

        expect(parseReadmeUsage(md, BASE).keyItems).toEqual([
            {
                description: [{ kind: 'text', text: 'called on change.' }],
                meta: '(value: string) => unknown',
                name: 'onChange',
            },
        ]);
    });

    it('throws when Quick Start is missing', () => {
        expect(() => parseReadmeUsage('# @acusti/demo\n', BASE)).toThrow(/Quick Start/);
    });

    it('throws when Quick Start has no code block', () => {
        const md = [
            '## Quick Start',
            'Just prose.',
            '### Key Props',
            '- **`value`**: the value.',
        ].join('\n');
        expect(() => parseReadmeUsage(md, BASE)).toThrow(/code block/);
    });

    it('throws when the Key subsection is missing', () => {
        const md = ['## Quick Start', '```ts', 'demo();', '```'].join('\n');
        expect(() => parseReadmeUsage(md, BASE)).toThrow(/Key Props/);
    });

    it('throws on broken anchor links inside Quick Start', () => {
        const md = [
            '## Quick Start',
            'See [Missing](#missing).',
            '```ts',
            'demo();',
            '```',
            '### Key Props',
            '- **`value`**: the value.',
        ].join('\n');
        expect(() => parseReadmeUsage(md, BASE)).toThrow(/#missing/);
    });

    it('accepts fence info strings and skips reference definitions after Key items', () => {
        const md = [
            '## Quick Start',
            '```ts title="example.ts"',
            'demo();',
            '```',
            '### Key Options',
            '- **`mode`**: see [Vite][].',
            '',
            '[vite]: https://vite.dev',
        ].join('\n');
        const usage = parseReadmeUsage(md, BASE);
        expect(usage.blocks[0]).toMatchObject({ kind: 'code', language: 'ts' });
        expect(usage.keyItems).toEqual([
            {
                description: [
                    { kind: 'text', text: 'see ' },
                    { href: 'https://vite.dev', kind: 'link', text: 'Vite' },
                    { kind: 'text', text: '.' },
                ],
                name: 'mode',
            },
        ]);
    });

    it('rejects nested bullets and trailing prose in the Key section', () => {
        const nested = [
            '## Quick Start',
            '```ts',
            'demo();',
            '```',
            '### Key Options',
            '- **`mode`**: outer.',
            '  - inner bullet',
        ].join('\n');
        expect(() => parseReadmeUsage(nested, BASE)).toThrow(/Nested list items/);

        const nestedPlus = [
            '## Quick Start',
            '```ts',
            'demo();',
            '```',
            '### Key Options',
            '- **`mode`**: outer.',
            '  + plus sub-item',
        ].join('\n');
        expect(() => parseReadmeUsage(nestedPlus, BASE)).toThrow(/Nested list items/);

        const nestedOrdered = [
            '## Quick Start',
            '```ts',
            'demo();',
            '```',
            '### Key Options',
            '- **`mode`**: outer.',
            '  1. ordered sub-item',
        ].join('\n');
        expect(() => parseReadmeUsage(nestedOrdered, BASE)).toThrow(/Nested list items/);

        for (const badMarker of ['+ **`other`**: desc.', '2. **`other`**: desc.']) {
            const topLevelBad = [
                '## Quick Start',
                '```ts',
                'demo();',
                '```',
                '### Key Options',
                '- **`mode`**: outer.',
                badMarker,
            ].join('\n');
            expect(() => parseReadmeUsage(topLevelBad, BASE)).toThrow(
                /Unsupported list marker/,
            );
        }

        const trailing = [
            '## Quick Start',
            '```ts',
            'demo();',
            '```',
            '### Key Options',
            '- **`mode`**: outer.',
            '',
            'Trailing paragraph that should not glue to mode.',
        ].join('\n');
        expect(() => parseReadmeUsage(trailing, BASE)).toThrow(/Unexpected non-list/);
    });

    it('rejects unsupported block Markdown in Quick Start prose', () => {
        const cases = [
            '- a bullet list',
            '> a blockquote',
            '#### A sub-heading',
            '  #### An indented sub-heading',
            '~~~ts',
            '  ~~~ts',
            '    indentedCode();',
        ];
        for (const badLine of cases) {
            const md = [
                '## Quick Start',
                badLine,
                '',
                '```ts',
                'demo();',
                '```',
                '### Key Options',
                '- **`mode`**: outer.',
            ].join('\n');
            expect(() => parseReadmeUsage(md, BASE), badLine).toThrow(
                /Unsupported block Markdown/,
            );
        }
    });
});
