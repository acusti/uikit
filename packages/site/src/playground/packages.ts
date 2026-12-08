import { lazyModule } from '../lazyModule.js';

/**
 * the packages whose components entries.tsx registers, kept apart from it so
 * a page can tell whether it has Playgrounds without loading the registry
 * and the components themselves
 */
export const PLAYGROUND_PACKAGES: ReadonlySet<string> = new Set([
    '@acusti/css-value-input',
    '@acusti/date-picker',
    '@acusti/dropdown',
    '@acusti/input-text',
]);

/** a package page’s Playgrounds, in a chunk with the registry and the components */
export const PackagePlaygrounds = lazyModule(
    'src/playground/PackagePlaygrounds.tsx',
    () => import('./PackagePlaygrounds.js'),
);
