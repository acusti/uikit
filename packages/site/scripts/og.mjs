// The link-preview (Open Graph) images: a 1200×630 PNG for the home page and
// one for each package, drawn as SVG and rasterized with resvg during the
// build. Social sites don’t render SVG previews, so these have to be PNGs.
//
// The text is set in the site’s own Jost, from static instances of its
// variable font in og-fonts/ (see the README there for why, and how to
// regenerate them when the font changes).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { Resvg } from '@resvg/resvg-js';

const OG_WIDTH = 1200;
const OG_HEIGHT = 630;

// the site’s tokens (tokens.css), in sRGB: resvg has no P3
const INK = '#141414';
const PAPER = '#ffffff';
const COLOURS = { cyan: '#35c3ed', magenta: '#ff0090', yellow: '#ffe600' };

const MARGIN = 72;
// the ink rule along the card’s foot
const RULE = 16;
// between the text and the shapes
const GUTTER = 64;
// the package page’s title tracking (package.css), in ems: looser than
// other display type, so the hyphens in a name stay apart
const TITLE_TRACKING = -0.025;
const FAMILY = 'Jost';
// Jost’s descenders reach about a quarter em below the baseline, and its
// capitals and ascenders about three quarters of an em above it
const DESCENT = 0.25;
const ASCENT = 0.75;

const FONT_DIRECTORY = fileURLToPath(new URL('og-fonts/', import.meta.url));
const WORDMARK_FILE = fileURLToPath(new URL('../src/wordmark.svg', import.meta.url));

const SHAPES = {
    circle: (x, y, size) =>
        `<circle cx="${x + size / 2}" cy="${y + size / 2}" r="${size / 2}"/>`,
    square: (x, y, size) => `<rect x="${x}" y="${y}" width="${size}" height="${size}"/>`,
    triangle: (x, y, size) =>
        `<polygon points="${x + size / 2},${y} ${x + size},${y + size} ${x},${y + size}"/>`,
};

/**
 * resvg’s font options for the fonts in og-fonts/ (or `directory`). It uses
 * only those, so a missing font fails here rather than falling back to
 * whatever the build machine has installed.
 * @param {string} [directory]
 */
export function getFontOptions(directory = FONT_DIRECTORY) {
    const fontFiles = [400, 500, 700].map((weight) =>
        join(directory, `jost-latin-${weight}.ttf`),
    );
    for (const file of fontFiles) {
        if (!existsSync(file))
            throw new Error(`The preview images’ font is missing: ${file}`);
    }
    return { defaultFontFamily: FAMILY, fontFiles, loadSystemFonts: false };
}

function escapeXML(text) {
    return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

/**
 * measures text as resvg sets it, so lines break and titles shrink by the
 * glyphs’ real widths rather than an estimate
 * @param {ReturnType<typeof getFontOptions>} font
 */
export function createMeasure(font) {
    const cache = new Map();
    return ({ size, spacing = 0, text, weight }) => {
        const key = `${size}|${spacing}|${weight}|${text}`;
        if (!cache.has(key)) {
            const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="4000" height="${size * 2}"><text x="0" y="${size}" font-family="${FAMILY}" font-size="${size}" font-weight="${weight}" letter-spacing="${spacing}">${escapeXML(text)}</text></svg>`;
            const box = new Resvg(svg, { font }).getBBox();
            cache.set(key, box == null ? 0 : box.x + box.width);
        }
        return cache.get(key);
    };
}

/**
 * breaks text into lines no wider than `width`, at spaces, and at most
 * `maxLines` of them; a last line that runs over ends in an ellipsis
 * @param {string} text
 * @param {number} width
 * @param {number} maxLines
 * @param {(text: string) => number} measure
 */
export function wrapText(text, width, maxLines, measure) {
    const words = text.split(/\s+/).filter(Boolean);
    const lines = [];
    let line = '';
    for (const word of words) {
        const next = line === '' ? word : `${line} ${word}`;
        if (line === '' || measure(next) <= width) {
            line = next;
        } else {
            lines.push(line);
            line = word;
        }
    }
    if (line !== '') lines.push(line);
    if (lines.length <= maxLines) return lines;
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last.includes(' ') && measure(`${last}…`) > width) {
        last = last.slice(0, last.lastIndexOf(' '));
    }
    kept[maxLines - 1] = `${last}…`;
    return kept;
}

/**
 * the largest font size, from `max` down, at which `measureAt` fits `width`
 * @param {number} width
 * @param {number} max
 * @param {(size: number) => number} measureAt
 */
export function fitSize(width, max, measureAt) {
    let size = max;
    while (size > 24 && measureAt(size) > width) size -= 4;
    return size;
}

/**
 * @typedef {{
 *   eyebrow: string,
 *   isWordmark?: boolean,
 *   lede: string,
 *   shapes: Array<{ colour: keyof typeof COLOURS, isOutlined?: boolean, shape: keyof typeof SHAPES }>,
 *   title: string,
 * }} Card
 */

// the height of the wordmark (src/wordmark.svg) set as a card’s title,
// whose letters fill its box
const WORDMARK_HEIGHT = 150;

/**
 * where a card’s parts go, with its title sized and its lede broken to fit
 * @param {Card} card
 * @param {ReturnType<typeof createMeasure>} measure
 */
export function getCardLayout(card, measure) {
    // one shape large, or a column of them (the home page’s three groups)
    const shapeSize = card.shapes.length === 1 ? 240 : 140;
    const gap = 36;
    const columnHeight = card.shapes.length * (shapeSize + gap) - gap;
    const shapeX = OG_WIDTH - MARGIN - shapeSize;
    // the text column: what’s left of the shapes
    const textWidth = shapeX - GUTTER - MARGIN;
    const titleSize = card.isWordmark
        ? WORDMARK_HEIGHT
        : fitSize(textWidth, 136, (size) =>
              measure({
                  size,
                  spacing: TITLE_TRACKING * size,
                  text: card.title,
                  weight: 700,
              }),
          );
    const ledeSize = 40;
    const ledeLeading = ledeSize * 1.3;
    const lede = wrapText(card.lede, textWidth, 3, (text) =>
        measure({ size: ledeSize, text, weight: 400 }),
    );
    // As on a package page, the eyebrow hangs from the top and the title and
    // lede stand on the foot, the lede’s descenders a margin above the rule.
    // The space between the title’s descenders and the lede’s capitals grows
    // with the title.
    const eyebrowY = MARGIN + 28;
    const lastLedeY = OG_HEIGHT - RULE - MARGIN - DESCENT * ledeSize;
    const ledeY = lastLedeY - (lede.length - 1) * ledeLeading;
    const titleDescent = card.isWordmark ? 0 : DESCENT * titleSize;
    const titleY = ledeY - ASCENT * ledeSize - titleDescent - (16 + 0.1 * titleSize);
    return {
        columnHeight,
        eyebrowY,
        gap,
        lede,
        ledeLeading,
        ledeSize,
        ledeY,
        shapeSize,
        shapeX,
        textWidth,
        titleSize,
        titleY,
    };
}

/**
 * the wordmark’s content and the box it’s drawn in, from src/wordmark.svg’s
 * markup, read rather than restated so a re-export can’t drift from the card
 * @param {string} svg
 */
export function parseWordmark(svg) {
    const match = /<svg\b[^>]*\bviewBox="([^"]+)"[^>]*>/.exec(svg);
    if (match == null) throw new Error(`The wordmark has no viewBox: ${WORDMARK_FILE}`);
    const [, , width, height] = match[1].split(/[\s,]+/).map(Number);
    return {
        content: svg.slice(match.index + match[0].length, svg.lastIndexOf('</svg>')),
        ratio: width / height,
        viewBox: match[1],
    };
}

/**
 * a card as SVG, its text set to fit
 * @param {Card} card
 * @param {{ measure: ReturnType<typeof createMeasure>, wordmark: ReturnType<typeof parseWordmark> }} options
 */
export function getCardSVG(card, { measure, wordmark }) {
    const layout = getCardLayout(card, measure);
    const { columnHeight, gap, lede, shapeSize, shapeX, titleSize, titleY } = layout;
    const shapes = card.shapes
        .map(({ colour, isOutlined = false, shape }, index) => {
            const y = (OG_HEIGHT - columnHeight) / 2 + index * (shapeSize + gap);
            const outline = SHAPES[shape](shapeX, y, shapeSize);
            if (isOutlined) {
                // a stroke clipped to its own shape stays inside the box a
                // filled one would fill, so it’s drawn at twice the width it shows
                const id = `outline-${index}`;
                return `<clipPath id="${id}">${outline}</clipPath><g fill="none" stroke="${COLOURS[colour]}" stroke-width="32" clip-path="url(#${id})">${outline}</g>`;
            }
            return `<g fill="${COLOURS[colour]}">${outline}</g>`;
        })
        .join('');
    const title = card.isWordmark
        ? `<svg x="${MARGIN}" y="${titleY - titleSize}" width="${titleSize * wordmark.ratio}" height="${titleSize}" viewBox="${wordmark.viewBox}" color="${INK}">${wordmark.content}</svg>`
        : `<text x="${MARGIN}" y="${titleY}" font-family="${FAMILY}" font-size="${titleSize}" font-weight="700" letter-spacing="${TITLE_TRACKING * titleSize}" fill="${INK}">${escapeXML(card.title)}</text>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${OG_WIDTH}" height="${OG_HEIGHT}" viewBox="0 0 ${OG_WIDTH} ${OG_HEIGHT}">
<rect width="${OG_WIDTH}" height="${OG_HEIGHT}" fill="${PAPER}"/>
${shapes}
${title}
<g font-family="${FAMILY}" fill="${INK}">
<text x="${MARGIN}" y="${layout.eyebrowY}" font-size="28" font-weight="500" letter-spacing="${0.12 * 28}">${escapeXML(card.eyebrow.toUpperCase())}</text>
${lede.map((line, index) => `<text x="${MARGIN}" y="${layout.ledeY + index * layout.ledeLeading}" font-size="${layout.ledeSize}" font-weight="400">${escapeXML(line)}</text>`).join('\n')}
</g>
<rect x="0" y="${OG_HEIGHT - RULE}" width="${OG_WIDTH}" height="${RULE}" fill="${INK}"/>
</svg>`;
}

/** renders cards to PNGs */
export function createCardRenderer() {
    const font = getFontOptions();
    const measure = createMeasure(font);
    const wordmark = parseWordmark(readFileSync(WORDMARK_FILE, 'utf8'));
    /** @param {Card} card */
    return (card) =>
        new Resvg(getCardSVG(card, { measure, wordmark }), { font }).render().asPng();
}
