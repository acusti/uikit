import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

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

function getContrast(foreground: string, background: string) {
    const [lighter, darker] = [getLuminance(foreground), getLuminance(background)].sort(
        (a, b) => b - a,
    );
    return (lighter + 0.05) / (darker + 0.05);
}

function getLuminance(hex: string) {
    const [red, green, blue] = [1, 3, 5].map((index) => {
        const channel = Number.parseInt(hex.slice(index, index + 2), 16) / 255;
        return channel <= 0.039_28 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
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

    it.each(pairs)(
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

    it('never sets text in a process colour', () => {
        const colours = /var\(--(?:cyan|group|magenta|yellow)\)/;
        // a shape is an SVG filled with currentColor, not text
        const shape = /(?:^|[\s.-])(?:shape|hero-(?:circle|square|triangle))/;
        const coloured = rules.filter((rule) =>
            colours.test(rule.declarations.get('color') ?? ''),
        );
        expect(coloured.length).toBeGreaterThan(0);
        expect(
            coloured
                .filter((rule) => !shape.test(rule.selector))
                .map((rule) => `${rule.file}: ${rule.selector}`),
        ).toEqual([]);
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
});
