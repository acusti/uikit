import { type LazyModule, lazyModule } from '../lazyModule.js';

/**
 * The Playground of each package that has one, in a chunk of its own with
 * its entry, so a package page loads neither the other components nor the
 * fields only their props need
 */
export const playgroundByPackage: Readonly<Partial<Record<string, LazyModule<object>>>> =
    {
        '@acusti/css-value-input': lazyModule(
            'src/playground/pages/CSSValueInputPlayground.tsx',
            () => import('./pages/CSSValueInputPlayground.js'),
        ),
        '@acusti/date-picker': lazyModule(
            'src/playground/pages/DatePickerPlayground.tsx',
            () => import('./pages/DatePickerPlayground.js'),
        ),
        '@acusti/dropdown': lazyModule(
            'src/playground/pages/DropdownPlayground.tsx',
            () => import('./pages/DropdownPlayground.js'),
        ),
        '@acusti/input-text': lazyModule(
            'src/playground/pages/InputTextPlayground.tsx',
            () => import('./pages/InputTextPlayground.js'),
        ),
    };
