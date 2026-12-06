// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import DatePickerScenario from './DatePickerScenario.js';
import { describePlacement } from './DropdownScenario.js';

describe('describePlacement', () => {
    const trigger = { bottom: 140, left: 100, right: 260, top: 100 };

    it('reads a panel below the trigger, from its left edge', () => {
        expect(
            describePlacement({ bottom: 400, left: 100, right: 300, top: 144 }, trigger),
        ).toBe('Below the trigger, lined up with its left edge');
    });

    it('reads a panel flipped above, ending at its right edge', () => {
        expect(
            describePlacement({ bottom: 96, left: 60, right: 260, top: 0 }, trigger),
        ).toBe('Above the trigger, lined up with its right edge');
    });

    it('reads a fill fallback: centred on the trigger and cut short', () => {
        const wide = { bottom: 440, left: 241, right: 417, top: 400 };
        expect(
            describePlacement(
                { bottom: 896, left: 273, right: 385, top: 444 },
                wide,
                true,
            ),
        ).toBe('Below the trigger, centred on it, cut short to fit, its list scrolling');
    });

    it('reads a panel that had to shift and cover the trigger', () => {
        expect(
            describePlacement({ bottom: 700, left: 20, right: 220, top: 10 }, trigger),
        ).toBe('Over the trigger, shifted to fit the window');
    });
});

describe('DatePickerScenario', () => {
    afterEach(cleanup);

    it('clears a stay that the new season leaves out', async () => {
        const user = userEvent.setup();
        render(<DatePickerScenario />);
        const year = __BUILD_YEAR__ + 1;
        expect(screen.getByText(/: 7 nights\./)).toBeDefined();
        // the stay is in June: a season that closes in May leaves it out
        const trigger = screen.getByRole('button', { name: /Season closes/ });
        await user.click(trigger);
        const dropdown = trigger.closest<HTMLElement>('.uktdropdown')!;
        await user.click(within(dropdown).getByText(`May ${year}`));
        expect(
            await screen.findByText(
                /The stay was outside the new season, so it was cleared\./,
            ),
        ).toBeDefined();
        expect(screen.getByText(/Pick a check-in day\./)).toBeDefined();
    });
});
