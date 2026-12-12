import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { parseReadmeUsage } from '../scripts/readme-usage.mjs';
import { getPackageRepositoryURL } from '../scripts/repository.mjs';
import {
    getBuiltOn,
    getBundleBadgeImageURL,
    getBundleBadgePageURL,
    getOutsideDependencies,
    getPackage,
    getPackagesInGroup,
    getPeerDependencies,
    getUsedBy,
    groups,
    packages,
    unlisted,
} from './catalog.js';
import { usageBySlug } from './usage/index.js';

const packagesDirectory = join(import.meta.dirname, '../..');

function getPublishedWorkspaceNames() {
    return readdirSync(packagesDirectory, { withFileTypes: true }).flatMap((entry) => {
        if (!entry.isDirectory()) return [];
        let manifest: { name?: string; private?: boolean };
        try {
            manifest = JSON.parse(
                readFileSync(join(packagesDirectory, entry.name, 'package.json'), 'utf8'),
            ) as typeof manifest;
        } catch {
            return [];
        }
        // private workspaces, like the docs and this site, aren’t packages for users
        if (manifest.name == null || manifest.private === true) return [];
        return [manifest.name];
    });
}

describe('catalog', () => {
    it('lists every published workspace package exactly once, in a group or as unlisted', () => {
        const names = [...packages.map((item) => item.name), ...unlisted];
        expect(new Set(names).size).toBe(names.length);
        expect(names.toSorted()).toEqual(getPublishedWorkspaceNames().toSorted());
    });

    it('puts every listed package in a group that exists', () => {
        const groupIds = new Set(groups.map((group) => group.id));
        for (const item of packages) {
            expect(groupIds).toContain(item.group);
        }
        for (const group of groups) {
            expect(getPackagesInGroup(group.id).length).toBeGreaterThan(0);
        }
    });

    it('gives each group its own shape and colour', () => {
        expect(new Set(groups.map((group) => group.shape)).size).toBe(groups.length);
        expect(new Set(groups.map((group) => group.colour)).size).toBe(groups.length);
    });

    it('counts the listed packages', () => {
        expect(packages).toHaveLength(13);
        expect(getPackage('use-bounding-client-rect')).toBeUndefined();
        expect(getPackage('use-is-out-of-bounds')).toBeUndefined();
    });

    it('derives what a package is built on from its dependencies', () => {
        const dropdown = getPackage('dropdown')!;
        expect(
            getBuiltOn(dropdown)
                .map((item) => item.slug)
                .toSorted(),
        ).toEqual(['matchmaking', 'use-keyboard-events']);
        expect(
            getBuiltOn(getPackage('css-value-input')!)
                .map((item) => item.slug)
                .toSorted(),
        ).toEqual(['css-values', 'input-text']);
        expect(getUsedBy(getPackage('input-text')!).map((item) => item.slug)).toEqual([
            'css-value-input',
        ]);
        expect(getBuiltOn(getPackage('parsing')!)).toEqual([]);
    });

    it('separates dependencies from outside the kit, and lists required peers', () => {
        expect(getOutsideDependencies(getPackage('dropdown')!)).toEqual(['clsx']);
        expect(getOutsideDependencies(getPackage('parsing')!)).toEqual([]);
        expect(getPeerDependencies(getPackage('dropdown')!)).toEqual([
            'react',
            'react-dom',
        ]);
        expect(getPeerDependencies(getPackage('parsing')!)).toEqual([]);
        // @oxvg/napi is an optional peer
        expect(getPeerDependencies(getPackage('vite-plugin-svg-react')!)).toEqual([
            'vite',
        ]);
    });

    it('keeps each pitch to one line', () => {
        for (const item of packages) {
            expect(item.pitch).not.toMatch(/\n/);
            expect(item.pitch.length).toBeLessThanOrEqual(120);
        }
    });

    it('names only Storybook titles that the docs workspace’s stories declare', () => {
        const storiesDirectory = join(packagesDirectory, 'docs/stories');
        const titles = readdirSync(storiesDirectory)
            .filter((file) => /\.stories\.tsx?$/.test(file))
            .flatMap((file) =>
                [
                    ...readFileSync(join(storiesDirectory, file), 'utf8').matchAll(
                        /^\s+title: '([^']+)',$/gm,
                    ),
                ].map((match) => match[1]),
            );
        const named = packages.flatMap((item) =>
            item.storybook == null ? [] : [item.storybook],
        );
        expect(named.length).toBeGreaterThan(0);
        for (const title of named) {
            expect(titles).toContain(title);
        }
    });

    it('gives every listed package a valid Quick Start, Key section and Usage chunk', () => {
        expect(Object.keys(usageBySlug).toSorted()).toEqual(
            packages.map((item) => item.slug).toSorted(),
        );
        for (const item of packages) {
            const readme = readFileSync(
                join(packagesDirectory, item.slug, 'README.md'),
                'utf8',
            );
            const usage = parseReadmeUsage(readme, getPackageRepositoryURL(item.slug));
            expect(
                usage.blocks.some((block) => block.kind === 'code'),
                item.name,
            ).toBe(true);
            expect(usage.keyItems.length, item.name).toBeGreaterThan(0);
        }
    });

    it('marks only packages with a browser bundle for minzip badges, matching their READMEs', () => {
        for (const item of packages) {
            const readme = readFileSync(
                join(packagesDirectory, item.slug, 'README.md'),
                'utf8',
            );
            const readmeHasMinzip = readme.includes(
                `https://bundlebadge.acusti.ca/minzip/${item.name}`,
            );
            expect(item.hasBundleSize, item.name).toBe(readmeHasMinzip);
        }
        expect(getBundleBadgeImageURL(getPackage('dropdown')!)).toBe(
            'https://bundlebadge.acusti.ca/minzip/@acusti/dropdown?style=bauhaus&color=magenta',
        );
        expect(getBundleBadgeImageURL(getPackage('parsing')!)).toBe(
            'https://bundlebadge.acusti.ca/minzip/@acusti/parsing?style=bauhaus&color=yellow',
        );
        expect(getBundleBadgeImageURL(getPackage('sheets')!)).toBe(
            'https://bundlebadge.acusti.ca/minzip/@acusti/sheets?style=bauhaus&color=cyan',
        );
        expect(getBundleBadgePageURL(getPackage('dropdown')!)).toBe(
            'https://bundlebadge.acusti.ca/package/@acusti/dropdown',
        );
    });
});
