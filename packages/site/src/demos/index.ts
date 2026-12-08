// The bespoke demos: one or more for each package that isn’t a component
// (the Data utilities, the Vite plugins, styling) and a scenario for each
// Interface package, shown on its package page above any Playgrounds, and
// featured on the home page where catalog.ts names one for a group.
import { type LazyModule, lazyModule } from '../lazyModule.js';
import { DROPDOWN_SCENARIO_ID, SITE_BUILD_ID } from './ids.js';

// each in a chunk of its own, loaded by the pages that show it
const CompilerExamples = lazyModule(
    'src/demos/compiler/CompilerExamples.tsx',
    () => import('./compiler/CompilerExamples.js'),
);
const CSSValuesTryIt = lazyModule(
    'src/demos/data/CSSValuesTryIt.tsx',
    () => import('./data/CSSValuesTryIt.js'),
);
const MatchmakingRanking = lazyModule(
    'src/demos/data/MatchmakingRanking.tsx',
    () => import('./data/MatchmakingRanking.js'),
);
const TextualTryIt = lazyModule(
    'src/demos/data/TextualTryIt.tsx',
    () => import('./data/TextualTryIt.js'),
);
const UniquifyTryIt = lazyModule(
    'src/demos/data/UniquifyTryIt.tsx',
    () => import('./data/UniquifyTryIt.js'),
);
const CSSValueInputScenario = lazyModule(
    'src/demos/interface/CSSValueInputScenario.tsx',
    () => import('./interface/CSSValueInputScenario.js'),
);
const DatePickerScenario = lazyModule(
    'src/demos/interface/DatePickerScenario.tsx',
    () => import('./interface/DatePickerScenario.js'),
);
const DropdownScenario = lazyModule(
    'src/demos/interface/DropdownScenario.tsx',
    () => import('./interface/DropdownScenario.js'),
);
const InputTextScenario = lazyModule(
    'src/demos/interface/InputTextScenario.tsx',
    () => import('./interface/InputTextScenario.js'),
);
const KeyboardEventsScenario = lazyModule(
    'src/demos/interface/KeyboardEventsScenario.tsx',
    () => import('./interface/KeyboardEventsScenario.js'),
);
const BreakThisJSON = lazyModule(
    'src/demos/parsing/BreakThisJSON.tsx',
    () => import('./parsing/BreakThisJSON.js'),
);
const ParsingStream = lazyModule(
    'src/demos/parsing/ParsingStream.tsx',
    () => import('./parsing/ParsingStream.js'),
);
const SiteBuild = lazyModule(
    'src/demos/toolchain/SiteBuild.tsx',
    () => import('./toolchain/SiteBuild.js'),
);
const StylingDemo = lazyModule(
    'src/demos/toolchain/StylingDemo.tsx',
    () => import('./toolchain/StylingDemo.js'),
);
const SvgReactDemo = lazyModule(
    'src/demos/toolchain/SvgReactDemo.tsx',
    () => import('./toolchain/SvgReactDemo.js'),
);

export type Demo = {
    Component: LazyModule<object>;
    /** what catalog.ts names to feature it */
    id: string;
    /** the package whose page shows it, if any: a featured demo may need none */
    packageName?: string;
};

export const demos: ReadonlyArray<Demo> = [
    {
        Component: DropdownScenario,
        id: DROPDOWN_SCENARIO_ID,
        packageName: '@acusti/dropdown',
    },
    {
        Component: DatePickerScenario,
        id: 'date-picker-scenario',
        packageName: '@acusti/date-picker',
    },
    {
        Component: CSSValueInputScenario,
        id: 'css-value-input-scenario',
        packageName: '@acusti/css-value-input',
    },
    {
        Component: InputTextScenario,
        id: 'input-text-scenario',
        packageName: '@acusti/input-text',
    },
    {
        Component: KeyboardEventsScenario,
        id: 'use-keyboard-events-scenario',
        packageName: '@acusti/use-keyboard-events',
    },
    { Component: ParsingStream, id: 'parsing-stream', packageName: '@acusti/parsing' },
    { Component: BreakThisJSON, id: 'parsing-break', packageName: '@acusti/parsing' },
    {
        Component: MatchmakingRanking,
        id: 'matchmaking-ranking',
        packageName: '@acusti/matchmaking',
    },
    { Component: UniquifyTryIt, id: 'uniquify-try-it', packageName: '@acusti/uniquify' },
    { Component: TextualTryIt, id: 'textual-try-it', packageName: '@acusti/textual' },
    {
        Component: CSSValuesTryIt,
        id: 'css-values-try-it',
        packageName: '@acusti/css-values',
    },
    {
        Component: CompilerExamples,
        id: 'compiler-examples',
        packageName: '@acusti/vite-plugin-react-compiler',
    },
    {
        Component: SvgReactDemo,
        id: 'svg-react-props',
        packageName: '@acusti/vite-plugin-svg-react',
    },
    { Component: StylingDemo, id: 'styling-sheet', packageName: '@acusti/styling' },
    // the Toolchain at work on this site, featured on the home page
    { Component: SiteBuild, id: SITE_BUILD_ID },
];

export function getDemo(id: string): Demo | undefined {
    return demos.find((demo) => demo.id === id);
}

export function getDemosForPackage(packageName: string): ReadonlyArray<Demo> {
    return demos.filter((demo) => demo.packageName === packageName);
}
