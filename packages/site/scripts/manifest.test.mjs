import { describe, expect, it } from 'vitest';

import { getChunkFiles, getModulePreloads } from './manifest.mjs';

// a build where shared chunks import the entry back, as Rolldown’s do (for
// React), and a lazy module imports another lazy module dynamically
const manifest = {
    _runtime: { file: 'assets/runtime.js' },
    _shared: { file: 'assets/shared.js', imports: ['src/entry.tsx', '_runtime'] },
    'src/Demo.tsx': {
        dynamicImports: ['src/Editor.tsx'],
        file: 'assets/Demo.js',
        imports: ['src/entry.tsx', '_shared', '_runtime'],
        isDynamicEntry: true,
    },
    'src/Editor.tsx': {
        file: 'assets/Editor.js',
        imports: ['src/entry.tsx', '_shared'],
        isDynamicEntry: true,
    },
    'src/entry.tsx': { file: 'assets/entry.js', imports: ['_runtime'], isEntry: true },
};

describe('getChunkFiles', () => {
    it('lists a chunk, then what it imports statically, once each', () => {
        expect(getChunkFiles(manifest, 'src/Demo.tsx')).toEqual([
            'assets/Demo.js',
            'assets/entry.js',
            'assets/shared.js',
            'assets/runtime.js',
        ]);
    });

    it('throws for a key the manifest doesn’t have', () => {
        expect(() => getChunkFiles(manifest, 'src/Missing.tsx')).toThrow(
            'The build manifest has no src/Missing.tsx',
        );
    });
});

describe('getModulePreloads', () => {
    it('gives each lazy module the chunks it needs beyond the entry’s', () => {
        expect(getModulePreloads(manifest, 'src/entry.tsx')).toEqual({
            'src/Demo.tsx': ['/assets/Demo.js', '/assets/shared.js'],
            'src/Editor.tsx': ['/assets/Editor.js', '/assets/shared.js'],
        });
    });
});
