// The compiler demo’s examples, as written. The build compiles each one
// (they are among live/sources.ts’s shipped sources), so the demo shows what
// @acusti/vite-plugin-react-compiler emits for it, and why it skipped one,
// without loading the compiler.
import searchResults from './examples/1-search-results.tsx?raw';
import useMatches from './examples/2-use-matches.tsx?raw';
import swatchPicker from './examples/3-swatch-picker.tsx?raw';
import renderCount from './examples/4-render-count.tsx?raw';

export type CompilerExample = {
    /** its file name in examples/, without the extension */
    readonly id: string;
    /** the file as written */
    readonly source: string;
    readonly title: string;
};

export const compilerExamples: ReadonlyArray<CompilerExample> = [
    { id: '1-search-results', source: searchResults, title: 'A derived list' },
    { id: '2-use-matches', source: useMatches, title: 'A hook' },
    { id: '3-swatch-picker', source: swatchPicker, title: 'An event handler' },
    { id: '4-render-count', source: renderCount, title: 'A rule-breaking component' },
];
