// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import BreakThisJSON, { BREAKAGES } from './BreakThisJSON.js';

afterEach(cleanup);

describe('Break this JSON', () => {
    it('reads every breakage with parseAsJSON, which JSON.parse can’t', () => {
        render(<BreakThisJSON />);
        for (const breakage of BREAKAGES) {
            fireEvent.click(screen.getByRole('button', { name: breakage.label }));
            expect(
                screen
                    .getByRole('button', { name: breakage.label })
                    .getAttribute('aria-pressed'),
            ).toBe('true');
            expect(screen.getByText('JSON.parse: ✕ throws')).toBeDefined();
            expect(document.querySelector('.parsing-value')!.textContent).toContain(
                '"name": "Process',
            );
        }
    });
});
