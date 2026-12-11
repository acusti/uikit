import { describe, expect, it } from 'vitest';

import {
    highlightSnippet,
    parseInline,
    parseReadmeUsage,
    slugifyHeading,
} from './readme-usage.mjs';

const BASE = 'https://github.com/acusti/uikit/tree/main/packages/demo';

describe('slugifyHeading', () => {
    it('matches GitHub heading anchors', () => {
        expect(slugifyHeading('API Reference')).toBe('api-reference');
        expect(slugifyHeading('Why Vite ≥ 8 only?')).toBe('why-vite-8-only');
        expect(slugifyHeading('`sortByBestMatch(options)`')).toBe(
            'sortbybestmatchoptions',
        );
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
});
