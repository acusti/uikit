import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
    createCardRenderer,
    createMeasure,
    fitSize,
    getCardLayout,
    getFontOptions,
    parseWordmark,
    wrapText,
} from './og.mjs';
import { getOGImages, OG_IMAGE_SIZE } from '../src/og.ts';

// ten units a character, so widths are easy to reason about
const measureChars = (text) => text.length * 10;

describe('wrapText', () => {
    it('breaks at spaces, keeping each line within the width', () => {
        expect(wrapText('one two three four five', 90, 5, measureChars)).toEqual([
            'one two',
            'three',
            'four five',
        ]);
    });

    it('keeps a word longer than the width on a line of its own', () => {
        expect(wrapText('a extraordinarily b', 50, 5, measureChars)).toEqual([
            'a',
            'extraordinarily',
            'b',
        ]);
    });

    it('ends the last line it keeps with an ellipsis when the text runs over', () => {
        expect(wrapText('one two three four five six', 90, 2, measureChars)).toEqual([
            'one two',
            'three…',
        ]);
    });

    it('collapses runs of whitespace, and gives no lines for no text', () => {
        expect(wrapText('  one \n two  ', 200, 3, measureChars)).toEqual(['one two']);
        expect(wrapText('', 200, 3, measureChars)).toEqual([]);
    });
});

describe('fitSize', () => {
    it('steps the size down until the text fits', () => {
        expect(fitSize(500, 136, (size) => size * 5)).toBe(100);
        expect(fitSize(1000, 136, (size) => size * 5)).toBe(136);
    });

    it('stops at its smallest size, fitting or not', () => {
        expect(fitSize(10, 136, () => 1000)).toBe(24);
    });
});

describe('parseWordmark', () => {
    // a re-export can open with a declaration or a comment, or change its box
    it('takes the box and content from the svg tag, wherever it starts', () => {
        expect(
            parseWordmark(
                '<?xml version="1.0"?><!-- mark --><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 50"><path d="M0 0"/></svg>\n',
            ),
        ).toEqual({ content: '<path d="M0 0"/>', ratio: 4, viewBox: '0 0 200 50' });
    });

    it('refuses a wordmark without a viewBox, which it couldn’t size', () => {
        expect(() => parseWordmark('<svg width="200" height="50"></svg>')).toThrow(
            /no viewBox/,
        );
    });
});

describe('the preview cards', () => {
    it('are PNGs at the size the page’s meta tags give', () => {
        const png = createCardRenderer()({
            eyebrow: '@acusti · Data',
            lede: 'A short pitch.',
            shapes: [{ colour: 'yellow', shape: 'triangle' }],
            title: 'textual',
        });
        // a PNG’s IHDR chunk holds its width and height, big-endian
        expect(png.subarray(1, 4).toString()).toBe('PNG');
        expect(png.readUInt32BE(16)).toBe(OG_IMAGE_SIZE.width);
        expect(png.readUInt32BE(20)).toBe(OG_IMAGE_SIZE.height);
    });

    // without its font, resvg would quietly set the text in a system font
    it('aren’t drawn without their font', async () => {
        const empty = await mkdtemp(join(tmpdir(), 'og-'));
        try {
            expect(() => getFontOptions(empty)).toThrow(/font is missing/);
        } finally {
            await rm(empty, { force: true, recursive: true });
        }
    });

    // a face that doesn’t answer to Jost at its weight falls back to the
    // nearest weight resvg has, without a warning
    it('set each weight in a face of its own', () => {
        const measure = createMeasure(getFontOptions());
        const widths = [400, 500, 700].map((weight) =>
            measure({ size: 100, text: 'MMMMMMMMMM', weight }),
        );
        expect(widths[0]).toBeLessThan(widths[1]);
        expect(widths[1]).toBeLessThan(widths[2]);
    });

    it('set longer text smaller, and break it into more lines', () => {
        const measure = createMeasure(getFontOptions());
        const shapes = [{ colour: 'cyan', shape: 'circle' }];
        const short = getCardLayout(
            { eyebrow: '', lede: 'Short.', shapes, title: 'textual' },
            measure,
        );
        const long = getCardLayout(
            {
                eyebrow: '',
                lede: 'Runs React Compiler in Vite through oxc’s Rust port, on a vetted version of its bindings.',
                shapes,
                title: 'vite-plugin-react-compiler',
            },
            measure,
        );
        expect(long.titleSize).toBeLessThan(short.titleSize);
        expect(short.lede).toEqual(['Short.']);
        expect(long.lede.length).toBeGreaterThan(1);
        for (const line of long.lede) {
            expect(
                measure({ size: long.ledeSize, text: line, weight: 400 }),
            ).toBeLessThanOrEqual(long.textWidth);
        }
    });

    // a pitch that grows past three lines, or a name too long to set large,
    // shows up here before it shows up truncated in someone’s feed
    it('fit every page’s text without cutting it short', () => {
        const measure = createMeasure(getFontOptions());
        for (const { card, path } of getOGImages()) {
            const layout = getCardLayout(card, measure);
            expect(layout.lede.join(' '), path).toBe(card.lede);
            expect(layout.titleSize, path).toBeGreaterThanOrEqual(56);
            // the title stands on the lede, so a taller one climbs toward the
            // eyebrow hanging from the top
            const titleTop =
                layout.titleY - (card.isWordmark ? 1 : 0.75) * layout.titleSize;
            expect(titleTop, path).toBeGreaterThan(layout.eyebrowY + 40);
        }
    });
});
