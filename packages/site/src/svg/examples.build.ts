// The SVG playground’s examples, as the build serves them (scripts/
// site-build.mjs): for each, its markup as written and as optimized, and for
// each variant of the options, the module the plugin generates (its TSX,
// before oxc compiles it) and what its markup says about how props act on
// it. All of it highlighted.
//
// The work happens as this module loads, in a top-level await: the build
// imports it through a Vite module runner, which closes once the import
// resolves, and the plugin loads @oxvg/napi with a dynamic import.
import { readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
    generateComponentModule,
    getComponentName,
} from '../../../vite-plugin-svg-react/src/generate.js';
import { createOptimizer } from '../../../vite-plugin-svg-react/src/optimize.js';
import { highlight } from '../live/highlight.js';
import { highlightXML } from './highlight.js';
import { getSVGTraits } from './traits.js';
import { getVariantKey, VARIANTS } from './variants.js';

/** the examples, from the site root */
export const SVG_EXAMPLE_FILES = [
    'src/shapes/triangle.svg',
    'src/demos/toolchain/svg-examples/badge.svg',
    'src/demos/toolchain/svg-examples/illustrator.svg',
    'src/demos/toolchain/svg-examples/stamp.svg',
];

const root = fileURLToPath(new URL('../..', import.meta.url));
// in Node, so on napi, as the site’s own build would optimize
const optimize = await createOptimizer(true, root);

export const examples = await Promise.all(
    SVG_EXAMPLE_FILES.map(async (path) => {
        const file = join(root, path);
        const original = await readFile(file, 'utf8');
        const optimized = optimize(original, file);
        return {
            componentName: getComponentName(file),
            file,
            name: basename(path),
            optimized: {
                bytes: Buffer.byteLength(optimized),
                highlighted: highlightXML(optimized),
            },
            original: {
                bytes: Buffer.byteLength(original),
                highlighted: highlightXML(original),
                markup: original,
            },
            path,
            variants: Object.fromEntries(
                VARIANTS.map((variant) => {
                    const svg = variant.optimize ? optimized : original;
                    const code = generateComponentModule(svg, file, {
                        dimensions: variant.dimensions,
                        icon: variant.icon,
                    });
                    const traits = getSVGTraits(svg);
                    return [
                        getVariantKey(variant),
                        {
                            highlighted: highlight(code),
                            ...traits,
                            // the root’s height as the component renders it:
                            // dimensions off removes it, and icon makes it
                            // 1em (the plugin’s README, under svg)
                            renderedHeight: variant.dimensions
                                ? variant.icon
                                    ? '1em'
                                    : traits.height
                                : null,
                            variant,
                        },
                    ];
                }),
            ),
        };
    }),
);
