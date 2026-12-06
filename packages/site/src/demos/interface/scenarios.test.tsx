// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { toDegrees, toMilliseconds } from './CSSValueInputScenario.js';
import DatePickerScenario from './DatePickerScenario.js';
import { describePlacement } from './DropdownScenario.js';
import KeyboardEventsScenario, {
    getOutcomes,
    printHooks,
} from './KeyboardEventsScenario.js';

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

describe('the property panel’s conversions', () => {
    it('reads an angle in any unit as degrees', () => {
        expect(toDegrees('15deg')).toBe(15);
        expect(toDegrees('0.25turn')).toBe(90);
        expect(toDegrees('100grad')).toBe(90);
        expect(toDegrees('-1rad')).toBeCloseTo(-57.2958);
        expect(toDegrees('12')).toBe(12);
        expect(toDegrees('a lot')).toBeNull();
    });

    it('reads a time in s or ms as milliseconds', () => {
        expect(toMilliseconds('0.2s')).toBe(200);
        expect(toMilliseconds('150ms')).toBe(150);
        expect(toMilliseconds('soon')).toBeNull();
    });
});

describe('the key layers’ log', () => {
    const configs = {
        modal: {
            ignoreUsedKeyboardEvents: false,
            isOpen: true,
            priority: 20,
            stops: true,
        },
        page: { ignoreUsedKeyboardEvents: true, isOpen: true, priority: 0, stops: false },
        panel: {
            ignoreUsedKeyboardEvents: true,
            isOpen: true,
            priority: 10,
            stops: true,
        },
    };

    it('marks the layers under one that returned false as not reached', () => {
        expect(
            getOutcomes(
                [{ claimed: true, layer: 'modal', stopped: true }],
                configs,
                false,
            ),
        ).toEqual([
            { layer: 'modal', outcome: 'stopped' },
            { layer: 'panel', outcome: 'not reached' },
            { layer: 'page', outcome: 'not reached' },
        ]);
    });

    it('marks the layers under one that returned false as not reached, in a field too', () => {
        // Enter in the modal’s field: the modal handles it and returns false
        expect(
            getOutcomes(
                [{ claimed: true, layer: 'modal', stopped: true }],
                configs,
                true,
            ),
        ).toEqual([
            { layer: 'modal', outcome: 'stopped' },
            { layer: 'panel', outcome: 'not reached' },
            { layer: 'page', outcome: 'not reached' },
        ]);
    });

    it('marks the layers that ignore keys a text field uses', () => {
        expect(
            getOutcomes(
                [{ claimed: false, layer: 'modal', stopped: false }],
                configs,
                true,
            ),
        ).toEqual([
            { layer: 'modal', outcome: 'passed' },
            { layer: 'panel', outcome: 'ignored' },
            { layer: 'page', outcome: 'ignored' },
        ]);
    });

    it('leaves out closed layers', () => {
        expect(
            getOutcomes(
                [{ claimed: true, layer: 'page', stopped: false }],
                {
                    ...configs,
                    modal: { ...configs.modal, isOpen: false },
                    panel: { ...configs.panel, isOpen: false },
                },
                false,
            ),
        ).toEqual([{ layer: 'page', outcome: 'handled' }]);
    });

    it('prints each layer’s hook call', () => {
        const code = printHooks(configs);
        expect(code).toContain('useKeyboardEvents({ onKeyDown: handlePageKeys });');
        expect(code).toContain(
            'useKeyboardEvents({ onKeyDown: isPanelOpen ? handlePanelKeys : undefined, priority: 10 });',
        );
        expect(code).toContain('    ignoreUsedKeyboardEvents: false,\n');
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

describe('KeyboardEventsScenario', () => {
    afterEach(cleanup);

    it('logs what each layer did, only while the focus is among them', () => {
        render(<KeyboardEventsScenario />);
        const stage = screen.getByRole('group', { name: 'Layers' });
        const log = screen.getByRole('log', { name: 'Latest keys' });
        act(() => stage.focus());
        fireEvent.keyDown(stage, { key: 'Escape' });
        expect(log.textContent).toBe(
            'EscapeModal: handled it and returned falsePanel: not reachedPage: not reached',
        );
        // the modal closed: the panel now gets the arrows first
        fireEvent.keyDown(stage, { key: 'ArrowDown' });
        expect(log.querySelectorAll(':scope > li')).toHaveLength(2);
        act(() => stage.blur());
        const event = new KeyboardEvent('keydown', {
            bubbles: true,
            cancelable: true,
            key: 'ArrowDown',
        });
        document.body.dispatchEvent(event);
        expect(log.querySelectorAll(':scope > li')).toHaveLength(2);
        expect(event.defaultPrevented).toBe(false);
    });

    it('moves the focus into a layer it opens, so the layers keep listening', () => {
        render(<KeyboardEventsScenario />);
        const stage = screen.getByRole('group', { name: 'Layers' });
        act(() => stage.focus());
        fireEvent.keyDown(stage, { key: 'Escape' });
        const open = screen.getByRole('button', { name: 'Open the modal' });
        act(() => open.focus());
        fireEvent.click(open);
        expect(document.activeElement).toBe(
            screen.getByRole('textbox', { name: 'Save as' }),
        );
        expect(screen.getByText('Listening: press keys.')).toBeDefined();
    });
});
