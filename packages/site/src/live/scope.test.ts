import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { IMPORTABLE, ImportError, requireModule } from './scope.js';

const manifest = JSON.parse(
    readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
) as { dependencies: Record<string, string> };

describe('requireModule', () => {
    it('offers React and every @acusti package the site depends on', () => {
        // the Stage API joins with the Stage (see scope.ts)
        const kit = Object.keys(manifest.dependencies).filter(
            (name) => name.startsWith('@acusti/') && name !== '@acusti/uikit-stage',
        );
        expect(IMPORTABLE.toSorted()).toEqual([...kit, 'react'].toSorted());
    });

    it('returns each module marked as an ES module, default export and all', () => {
        for (const specifier of [...IMPORTABLE, 'react/jsx-runtime']) {
            const module = requireModule(specifier);
            expect(module.__esModule, specifier).toBe(true);
            expect(Object.isFrozen(module), specifier).toBe(true);
            // its own exports, not just the marker
            expect(Object.keys(module).length, specifier).toBeGreaterThan(1);
        }
        const dropdown = requireModule('@acusti/dropdown');
        expect(dropdown.__esModule).toBe(true);
        expect(dropdown.default).toBeTypeOf('function');
        expect(requireModule('react').useState).toBeTypeOf('function');
        expect(requireModule('react/jsx-runtime').jsx).toBeTypeOf('function');
    });

    it('refuses anything else, naming what it can import', () => {
        expect(() => requireModule('lodash')).toThrow(ImportError);
        expect(() => requireModule('lodash')).toThrow(
            /^Can’t import 'lodash'\. The editor can import '@acusti\/css-value-input', .*'react'\.$/,
        );
        expect(() => requireModule('react-dom')).toThrow(ImportError);
    });
});
