// The options the SVG playground offers, the plugin’s `optimize` and its
// `svg` options `icon` and `dimensions`, each on or off. The build makes
// every example in each of these ways, so browsing them runs no plugin
// code in the browser.

export type Variant = { dimensions: boolean; icon: boolean; optimize: boolean };

export const VARIANTS: ReadonlyArray<Variant> = [false, true].flatMap((optimize) =>
    [false, true].flatMap((icon) =>
        [false, true].map((dimensions) => ({ dimensions, icon, optimize })),
    ),
);

/** a variant’s key in the examples’ data, such as `o-d` for optimize and dimensions */
export const getVariantKey = ({ dimensions, icon, optimize }: Variant) =>
    `${optimize ? 'o' : '-'}${icon ? 'i' : '-'}${dimensions ? 'd' : '-'}`;
