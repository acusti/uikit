// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { getPrecompiled } from '../../live/precompiled.js';
import { getExampleSources } from '../../live/sources.js';
import CompilerExamples, { getCacheSize } from './CompilerExamples.js';
import { compilerExamples } from './examples.js';

afterEach(cleanup);

describe('the compiler examples', () => {
    it('lists every file in examples/, which the build compiles', () => {
        expect(compilerExamples.map((example) => example.source)).toEqual(
            getExampleSources(),
        );
        for (const example of compilerExamples) {
            expect(getPrecompiled(example.source), example.id).toBeDefined();
        }
    });

    it('memoize all but the last, which the compiler skips and says why', () => {
        for (const example of compilerExamples.slice(0, -1)) {
            const compiled = getPrecompiled(example.source)!;
            expect(getCacheSize(compiled.code), example.id).toBeGreaterThan(0);
            expect(compiled.errors, example.id).toEqual([]);
        }
        const skipped = getPrecompiled(compilerExamples.at(-1)!.source)!;
        expect(getCacheSize(skipped.code)).toBe(0);
        expect(skipped.errors.length).toBeGreaterThan(0);
    });

    it('switch between examples, with the diagnostics of a skipped one', () => {
        render(<CompilerExamples />);
        const region = screen.getByRole('region', { name: 'Compiled at build time' });
        const first = getPrecompiled(compilerExamples[0].source)!;
        expect(region.textContent).toContain(`_c(${getCacheSize(first.code)})`);
        // the summary sets the code it names as code
        const summaryCode = [...region.querySelectorAll('p code')].map(
            (code) => code.textContent,
        );
        expect(summaryCode).toEqual([`_c(${getCacheSize(first.code)})`, 'if']);
        fireEvent.click(
            screen.getByRole('button', { name: 'A rule-breaking component' }),
        );
        expect(region.textContent).toContain('left this one as it was');
        expect(region.textContent).toContain('Line 5, column');
        expect(region.textContent).toContain('Cannot access refs during render');
    });
});
