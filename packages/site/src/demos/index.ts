// The bespoke demos: one or more for each package that isn’t a component
// (the Data utilities, the Vite plugins, styling) and a scenario for each
// Interface package, shown on its package page above any Playgrounds, and
// featured on the home page where catalog.ts names one for a group.
import type { ComponentType } from 'react';

import CompilerExamples from './compiler/CompilerExamples.js';
import CSSValuesTryIt from './data/CSSValuesTryIt.js';
import MatchmakingRanking from './data/MatchmakingRanking.js';
import TextualTryIt from './data/TextualTryIt.js';
import UniquifyTryIt from './data/UniquifyTryIt.js';
import CSSValueInputScenario from './interface/CSSValueInputScenario.js';
import DatePickerScenario from './interface/DatePickerScenario.js';
import DropdownScenario, { DROPDOWN_SCENARIO_ID } from './interface/DropdownScenario.js';
import InputTextScenario from './interface/InputTextScenario.js';
import KeyboardEventsScenario from './interface/KeyboardEventsScenario.js';
import BreakThisJSON from './parsing/BreakThisJSON.js';
import ParsingStream from './parsing/ParsingStream.js';
import SiteBuild, { SITE_BUILD_ID } from './toolchain/SiteBuild.js';
import StylingDemo from './toolchain/StylingDemo.js';
import SvgReactDemo from './toolchain/SvgReactDemo.js';

export type Demo = {
    Component: ComponentType;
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
