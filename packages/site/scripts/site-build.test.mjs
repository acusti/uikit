import { describe, expect, it } from 'vitest';

import {
    CODE_EDITOR_CHUNK,
    findMemoized,
    getInitialChunks,
    getProbe,
    isDeclaredIn,
} from './site-build.mjs';

describe('findMemoized', () => {
    it('names each function that calls the compiler runtime, and its kind', () => {
        const code = `
import { c as _c } from "react/compiler-runtime";
import { memo } from "react";
export default function Card(t0) { const $ = _c(2); return null; }
const useThing = () => { const $ = _c(1); return 1; };
export const Wrapped = memo(function (t0) { const $ = _c(3); return null; });
function helper() { return 1; }
`;
        expect(findMemoized(code)).toEqual([
            { kind: 'component', name: 'Card' },
            { kind: 'hook', name: 'useThing' },
            { kind: 'component', name: 'Wrapped' },
        ]);
    });

    it('finds nothing in a module that doesn’t import the runtime', () => {
        expect(findMemoized('const c = (n) => n; c(1);')).toEqual([]);
    });
});

describe('getProbe', () => {
    it('takes the longest run a JS string holds unescaped', () => {
        expect(getProbe('a{font-family:"Jost",sans-serif;color:red}')).toBe(
            ',sans-serif;color:red}',
        );
        // a backslash or a line break is escaped in a JS string too
        expect(getProbe('a{content:"\\2014"}\nbody{margin:0;padding:0}')).toBe(
            'body{margin:0;padding:0}',
        );
    });
});

describe('the lists the demos depend on', () => {
    it('include the styling demo’s sheet and the svg-react demo’s SVG', async () => {
        const { SOURCE_SHEETS, SVG_REACT_FILES } = await import('./site-build.mjs');
        const { default: sheetDemo } =
            await import('../src/demos/toolchain/sheet-demo.css?sheet');
        const { SVG_FILE } = await import('../src/demos/toolchain/SvgReactDemo.tsx');
        expect(SOURCE_SHEETS).toContain(sheetDemo.href);
        expect(SVG_REACT_FILES).toContain(SVG_FILE);
    });
});

describe('isDeclaredIn', () => {
    it('finds a function’s declaration, renamed by the bundler or not', () => {
        expect(isDeclaredIn('function Dropdown(t0) {}', 'Dropdown')).toBe(true);
        expect(isDeclaredIn('function Dropdown$1(t0) {}', 'Dropdown')).toBe(true);
        expect(isDeclaredIn('const useThing = () => {}', 'useThing')).toBe(true);
        expect(isDeclaredIn('function DropdownItem() {}', 'Dropdown')).toBe(false);
        expect(isDeclaredIn('Menubar();', 'Menubar')).toBe(false);
    });
});

describe('getInitialChunks', () => {
    const chunk = (fileName, imports = [], isEntry = false, name = fileName) => ({
        fileName,
        imports,
        isEntry,
        name,
    });

    // Rolldown puts its runtime in a chunk of its own, which the entry and
    // the lazy chunks import; shared chunks import the entry back (for React)
    it('finds the entry and every chunk it imports statically, and no other', () => {
        const chunks = [
            chunk('entry.js', ['runtime.js'], true),
            chunk('runtime.js'),
            chunk('Demo.js', ['entry.js', 'shared.js', 'runtime.js']),
            chunk('shared.js', ['entry.js']),
        ];
        expect([...getInitialChunks(chunks)].map((item) => item.fileName)).toEqual([
            'entry.js',
            'runtime.js',
        ]);
    });

    it('includes the code editor’s chunk when the entry imports it', () => {
        const chunks = [
            chunk('entry.js', ['runtime.js', 'editor.js'], true),
            chunk('runtime.js'),
            chunk('editor.js', ['entry.js'], false, CODE_EDITOR_CHUNK),
        ];
        expect([...getInitialChunks(chunks)].map((item) => item.name)).toContain(
            CODE_EDITOR_CHUNK,
        );
    });
});
