import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

import { describe, expect, it } from 'vitest';

// Checks every pairing of text colour and ground the site’s CSS declares in
// one rule against WCAG AA, and that the three process colours are never
// text: a fill of one (a current or selected state) carries only ink, which
// clears 4.5:1 on each.

const sourceDirectory = import.meta.dirname;

const files = readdirSync(sourceDirectory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.css'))
    .map((entry) => join(entry.parentPath, entry.name));

type Rule = { declarations: Map<string, string>; file: string; selector: string };

function parseRules(file: string): Array<Rule> {
    const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const rules: Array<Rule> = [];
    // only innermost blocks: at-rule wrappers have a nested block instead
    for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const declarations = new Map<string, string>();
        for (const declaration of match[2].split(';')) {
            const colon = declaration.indexOf(':');
            if (colon === -1) continue;
            declarations.set(
                declaration.slice(0, colon).trim(),
                declaration.slice(colon + 1).trim(),
            );
        }
        rules.push({ declarations, file, selector: match[1].trim() });
    }
    return rules;
}

const rules = files.flatMap(parseRules);

const palette = new Map<string, string>();
for (const rule of rules) {
    if (rule.selector !== ':root') continue;
    for (const [property, value] of rule.declarations) {
        if (/^#[0-9a-f]{6}$/i.test(value)) palette.set(property, value);
    }
}

// the wide-gamut versions, set in oklch() inside @media (color-gamut: p3),
// which the hex palette above leaves out
const p3Palette = new Map<string, string>();
for (const rule of rules) {
    if (rule.selector !== ':root') continue;
    for (const [property, value] of rule.declarations) {
        if (value.startsWith('oklch(')) p3Palette.set(property, value);
    }
}

function getContrast(foreground: string, background: string) {
    return getRatio(getLuminance(foreground), getLuminance(background));
}

function getLuminance(hex: string) {
    const [red, green, blue] = [1, 3, 5].map((index) => {
        const channel = Number.parseInt(hex.slice(index, index + 2), 16) / 255;
        return channel <= 0.039_28 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/**
 * The relative luminance (CIE Y) of an oklch() colour, through OKLab and
 * linear sRGB. A P3 colour outside sRGB gives channels below 0 or above 1,
 * but Y, their weighted sum, is still its luminance.
 */
function getOklchLuminance(value: string) {
    const match = value.match(/^oklch\(([\d.]+)%\s+([\d.]+)\s+([\d.]+)\)$/);
    if (match == null) throw new Error(`Unreadable oklch(): ${value}`);
    const lightness = Number(match[1]) / 100;
    const chroma = Number(match[2]);
    const hue = (Number(match[3]) * Math.PI) / 180;
    const a = chroma * Math.cos(hue);
    const b = chroma * Math.sin(hue);
    const l = (lightness + 0.396_337_777_4 * a + 0.215_803_757_3 * b) ** 3;
    const m = (lightness - 0.105_561_345_8 * a - 0.063_854_172_8 * b) ** 3;
    const s = (lightness - 0.089_484_177_5 * a - 1.291_485_548 * b) ** 3;
    const red = 4.076_741_662_1 * l - 3.307_711_591_3 * m + 0.230_969_929_2 * s;
    const green = -1.268_438_004_6 * l + 2.609_757_401_1 * m - 0.341_319_396_5 * s;
    const blue = -0.004_196_086_3 * l - 0.703_418_614_7 * m + 1.707_614_701 * s;
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function getRatio(first: number, second: number) {
    const [lighter, darker] = [first, second].sort((x, y) => y - x);
    return (lighter + 0.05) / (darker + 0.05);
}

// highlighted code: a rule in code.css whose every selector is scoped to
// .code-highlight, which code.css itself puts on ink (checked below)
function isCode(rule: Rule) {
    return (
        basename(rule.file) === 'code.css' &&
        rule.selector
            .split(',')
            .every((selector) => selector.trim().startsWith('.code-highlight'))
    );
}

function resolve(value: string | undefined) {
    const name = value?.match(/^var\((--[\w-]+)\)$/)?.[1];
    return name == null ? undefined : palette.get(name);
}

// every value --group takes, set by a [data-colour] rule
const groupColours = rules.flatMap((rule) => {
    const group = rule.declarations.get('--group');
    return group == null ? [] : [group];
});

const pairs = rules.flatMap((rule) => {
    const foreground = rule.declarations.get('color');
    // either property sets the ground
    const background =
        rule.declarations.get('background') ?? rule.declarations.get('background-color');
    if (foreground == null || background == null) return [];
    // a ground of the group’s colour is checked against each group colour
    const grounds = background === 'var(--group)' ? groupColours : [background];
    return grounds.map((ground) => ({
        background: ground,
        foreground,
        selector: rule.selector,
    }));
});

describe('colour contrast', () => {
    it('reads the palette from :root', () => {
        expect([...palette.keys()].toSorted()).toEqual([
            '--cyan',
            '--ink',
            '--magenta',
            '--paper',
            '--yellow',
        ]);
    });

    it('finds the surfaces', () => {
        expect(pairs.length).toBeGreaterThanOrEqual(2);
    });

    // contrast-color() is black or white, whichever contrasts more, and one
    // of them always clears 4.5:1 (the larger of a colour’s contrasts with
    // black and with white is at least √21), so it passes on its own ground
    const isContrasted = ({ foreground }: { foreground: string }) =>
        foreground.startsWith('contrast-color(');

    it.each(pairs.filter((pair) => !isContrasted(pair)))(
        '$selector: $foreground on $background meets WCAG AA',
        ({ background, foreground }) => {
            const foregroundHex = resolve(foreground);
            const backgroundHex = resolve(background);
            expect(foregroundHex, foreground).toBeDefined();
            expect(backgroundHex, background).toBeDefined();
            expect(getContrast(foregroundHex!, backgroundHex!)).toBeGreaterThanOrEqual(
                4.5,
            );
        },
    );

    it.each(pairs.filter(isContrasted))(
        '$selector: $foreground is the contrast colour of its own ground',
        ({ background, foreground }) => {
            expect(foreground).toBe(`contrast-color(${background})`);
        },
    );

    it('never sets text in a process colour, except code on ink', () => {
        const colours = /var\(--(?:cyan|group|magenta|yellow)\)/;
        // a shape is an SVG filled with currentColor, not text
        const shape = /(?:^|[\s.-])(?:shape|hero-(?:circle|square|triangle))/;
        const coloured = rules.filter((rule) =>
            colours.test(rule.declarations.get('color') ?? ''),
        );
        expect(coloured.length).toBeGreaterThan(0);
        expect(
            coloured
                .filter((rule) => !shape.test(rule.selector) && !isCode(rule))
                .map((rule) => `${rule.file}: ${rule.selector}`),
        ).toEqual([]);
    });

    it('puts highlighted code on ink, which its colours are checked against', () => {
        const surface = rules.find(
            (rule) =>
                basename(rule.file) === 'code.css' && rule.selector === '.code-highlight',
        );
        expect(surface?.declarations.get('background')).toBe('var(--ink)');
        expect(surface?.declarations.get('color')).toBe('var(--paper)');
    });

    it('colours code tokens only with what meets WCAG AA on ink', () => {
        // the tokens: code.css rules that set text in a process colour (the
        // surface and the selection set paper and ink, checked as pairs)
        const tokens = rules.filter(
            (rule) =>
                isCode(rule) &&
                /var\(--(?:cyan|magenta|yellow)\)/.test(
                    rule.declarations.get('color') ?? '',
                ),
        );
        expect(tokens.length).toBeGreaterThan(0);
        const ink = palette.get('--ink')!;
        for (const rule of tokens) {
            const foreground = rule.declarations.get('color');
            const name = foreground?.match(/^var\((--[\w-]+)\)$/)?.[1];
            expect(name, rule.selector).toBeDefined();
            expect(
                getContrast(palette.get(name!)!, ink),
                rule.selector,
            ).toBeGreaterThanOrEqual(4.5);
            // and its wide-gamut version: code is coloured only with the process
            // colours, which all have one
            const p3 = p3Palette.get(name!);
            expect(p3, rule.selector).toBeDefined();
            expect(
                getRatio(getLuminance(ink), getOklchLuminance(p3!)),
                `${rule.selector} (P3)`,
            ).toBeGreaterThanOrEqual(4.5);
        }
    });

    it('puts only ink on a process colour fill', () => {
        // a selected or current state may fill with a process colour, with ink
        // on it; the pairs above check that ink against each fill
        const colours = /var\(--(?:cyan|group|magenta|yellow)\)/;
        const filled = rules.filter((rule) =>
            ['background', 'background-color'].some((property) =>
                colours.test(rule.declarations.get(property) ?? ''),
            ),
        );
        expect(filled.length).toBeGreaterThan(0);
        expect(
            filled
                .filter((rule) => rule.declarations.get('color') !== 'var(--ink)')
                .map((rule) => `${rule.file}: ${rule.selector}`),
        ).toEqual([]);
    });

    it('sets each group colour to one of the process colours', () => {
        for (const rule of rules) {
            const group = rule.declarations.get('--group');
            if (group == null) continue;
            expect(group).toMatch(/^var\(--(?:cyan|magenta|yellow)\)$/);
        }
    });

    it('keeps ink on each P3 process colour at WCAG AA, as on its sRGB fallback', () => {
        expect([...p3Palette.keys()].toSorted()).toEqual([
            '--cyan',
            '--magenta',
            '--yellow',
        ]);
        const ink = getLuminance(palette.get('--ink')!);
        for (const [name, value] of p3Palette) {
            const ratio = getRatio(ink, getOklchLuminance(value));
            expect(ratio, name).toBeGreaterThanOrEqual(4.5);
            // a P3 version keeps its fallback’s lightness, so the ratio barely moves
            expect(
                Math.abs(ratio - getContrast(palette.get('--ink')!, palette.get(name)!)),
                name,
            ).toBeLessThan(0.5);
        }
    });
});
