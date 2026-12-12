import { type LazyModule, lazyModule } from '../lazyModule.js';

/**
 * Each package’s Usage section in a chunk of its own, so a package page
 * loads only its own README excerpt rather than all thirteen.
 */
export const usageBySlug: Readonly<Partial<Record<string, LazyModule<object>>>> = {
    'css-value-input': lazyModule(
        'virtual:package-usage/css-value-input',
        () => import('virtual:package-usage/css-value-input'),
    ),
    'css-values': lazyModule(
        'virtual:package-usage/css-values',
        () => import('virtual:package-usage/css-values'),
    ),
    'date-picker': lazyModule(
        'virtual:package-usage/date-picker',
        () => import('virtual:package-usage/date-picker'),
    ),
    dropdown: lazyModule(
        'virtual:package-usage/dropdown',
        () => import('virtual:package-usage/dropdown'),
    ),
    'input-text': lazyModule(
        'virtual:package-usage/input-text',
        () => import('virtual:package-usage/input-text'),
    ),
    matchmaking: lazyModule(
        'virtual:package-usage/matchmaking',
        () => import('virtual:package-usage/matchmaking'),
    ),
    parsing: lazyModule(
        'virtual:package-usage/parsing',
        () => import('virtual:package-usage/parsing'),
    ),
    sheets: lazyModule(
        'virtual:package-usage/sheets',
        () => import('virtual:package-usage/sheets'),
    ),
    textual: lazyModule(
        'virtual:package-usage/textual',
        () => import('virtual:package-usage/textual'),
    ),
    uniquify: lazyModule(
        'virtual:package-usage/uniquify',
        () => import('virtual:package-usage/uniquify'),
    ),
    'use-keyboard-events': lazyModule(
        'virtual:package-usage/use-keyboard-events',
        () => import('virtual:package-usage/use-keyboard-events'),
    ),
    'vite-plugin-react-compiler': lazyModule(
        'virtual:package-usage/vite-plugin-react-compiler',
        () => import('virtual:package-usage/vite-plugin-react-compiler'),
    ),
    'vite-plugin-svg-react': lazyModule(
        'virtual:package-usage/vite-plugin-svg-react',
        () => import('virtual:package-usage/vite-plugin-svg-react'),
    ),
};
