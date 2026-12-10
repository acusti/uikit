// @vitest-environment happy-dom
import {
    act,
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { toDegrees, toMilliseconds } from './CSSValueInputScenario.js';
import DatePickerScenario from './DatePickerScenario.js';
import DropdownScenario, { describePlacement } from './DropdownScenario.js';
import InputTextScenario from './InputTextScenario.js';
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

    // ar-EG is the option whose calendar differs most: Arabic names and
    // digits, a Saturday start, and a right-to-left layout
    it('shows the calendar, and prints its code, in the locale picked', async () => {
        const user = userEvent.setup();
        render(<DatePickerScenario />);
        const year = __BUILD_YEAR__ + 1;
        const trigger = screen.getByRole('button', { name: /Locale/ });
        await user.click(trigger);
        const dropdown = trigger.closest<HTMLElement>('.uktdropdown')!;
        await user.click(within(dropdown).getByText('ar-EG'));
        const yearInArabic = new Intl.NumberFormat('ar-EG', {
            useGrouping: false,
        }).format(year);
        const title = await screen.findByRole('heading', {
            name: `يونيو ${yearInArabic}`,
        });
        expect(title.closest('[dir]')?.getAttribute('dir')).toBe('rtl');
        // the arrows’ names are the site’s English, so only the calendar
        // itself is marked as Arabic
        expect(
            screen.getByRole('button', { name: 'Previous Month' }).closest('[lang]'),
        ).toBeNull();
        // the printed code wraps the picker in the dir it needs to lay out so
        expect(screen.getByText(/<div dir="rtl">/).textContent).toMatch(/locale="ar-EG"/);
    });
});

describe('InputTextScenario', () => {
    afterEach(cleanup);

    it('leaves the notes on Escape, keeping what was written', async () => {
        const user = userEvent.setup();
        render(<InputTextScenario />);
        const notes = screen.getByRole('textbox', { name: 'Notes' });
        await user.click(notes);
        await user.keyboard('{Control>}{End}{/Control} More.');
        const text = (notes as HTMLTextAreaElement).value;
        expect(text).toMatch(/ More\.$/);
        await user.keyboard('{Escape}');
        expect(document.activeElement).not.toBe(notes);
        expect((notes as HTMLTextAreaElement).value).toBe(text);
    });

    it('keeps a heading’s change on Enter, with Double-click to edit off', async () => {
        const user = userEvent.setup();
        render(<InputTextScenario />);
        await user.click(screen.getByRole('checkbox', { name: /Double-click to edit/ }));
        const title = screen.getByRole('textbox', { name: 'Title' });
        await user.click(title);
        await user.keyboard('{Control>}a{/Control}Five inks{Enter}');
        expect(document.activeElement).not.toBe(title);
        expect(screen.getByText('Title: “Four inks” is now “Five inks”')).toBeDefined();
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
        expect(within(log).getAllByText('ArrowDown')).toHaveLength(1);
        act(() => stage.blur());
        const event = new KeyboardEvent('keydown', {
            bubbles: true,
            cancelable: true,
            key: 'ArrowDown',
        });
        document.body.dispatchEvent(event);
        expect(within(log).getAllByText('ArrowDown')).toHaveLength(1);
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

describe('DropdownScenario’s drag', () => {
    // happy-dom lays nothing out: give the stage and the window a browser’s
    // geometry, and the trigger its place in the stage or, floating, the
    // place its translate from the stage’s top left puts it
    const STAGE = { bottom: 600, left: 100, right: 600, top: 200 };
    const WINDOW_SIZE = { height: 900, width: 1440 };
    // where the docked trigger sits in the window, as the page’s scroll moves it
    let DOCKED = { left: 300, top: 400 };

    const getRect = (element: HTMLElement): Partial<DOMRect> => {
        const { classList } = element;
        if (classList.contains('dropdown-stage')) return STAGE;
        if (classList.contains('dropdown-scenario-puck')) {
            if (!classList.contains('is-floating')) return DOCKED;
            const [x, y] = element.style.translate.split(' ').map(parseFloat);
            return { left: STAGE.left + x, top: STAGE.top + y };
        }
        return {};
    };

    beforeEach(() => {
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
            function (this: HTMLElement) {
                const rect = getRect(this);
                const zero = {
                    bottom: 0,
                    height: 0,
                    left: 0,
                    right: 0,
                    top: 0,
                    width: 0,
                };
                return { ...zero, ...rect, toJSON: () => rect, x: 0, y: 0 } as DOMRect;
            },
        );
        vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(
            function (this: HTMLElement) {
                return this === document.documentElement ? WINDOW_SIZE.width : 0;
            },
        );
        vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(
            function (this: HTMLElement) {
                return this === document.documentElement ? WINDOW_SIZE.height : 0;
            },
        );
    });

    afterEach(() => {
        cleanup();
        vi.restoreAllMocks();
        DOCKED = { left: 300, top: 400 };
    });

    const setup = () => {
        render(<DropdownScenario />);
        const grip = screen.getByRole('button', { name: 'Move the time zone dropdown' });
        const puck = grip.closest<HTMLElement>('.dropdown-scenario-puck')!;
        // the panel’s button offers to take it out only while it’s docked
        const isFloating = () =>
            screen.queryByRole('button', { name: 'Take it onto the page' }) == null;
        const point = (x: number, y: number) => ({
            clientX: x,
            clientY: y,
            pointerId: 1,
        });
        const press = (x: number, y: number) =>
            fireEvent.pointerDown(grip, { button: 0, ...point(x, y) });
        const move = (x: number, y: number) => fireEvent.pointerMove(grip, point(x, y));
        const release = (x: number, y: number) => fireEvent.pointerUp(grip, point(x, y));
        return { grip, isFloating, move, press, puck, release };
    };

    it('floats where it is as a drag starts, follows the pointer and stops at the window’s edges', () => {
        const { isFloating, move, press, puck, release } = setup();
        expect(isFloating()).toBe(false);
        expect(puck.style.translate).toBe('');
        press(310, 410);
        expect(isFloating()).toBe(true);
        expect(puck.style.translate).toBe('200px 200px');
        move(330, 420);
        expect(puck.style.translate).toBe('220px 210px');
        // past the window’s corner: held at its limit, the window’s bottom
        // left, from the stage’s top left
        move(-500, 2000);
        expect(puck.style.translate).toBe('-100px 700px');
        // let go outside the stage: it stays on the page
        release(-500, 2000);
        expect(isFloating()).toBe(true);
        expect(puck.style.translate).toBe('-100px 700px');
    });

    it('docks again when it is let go over the stage', () => {
        const { isFloating, move, press, puck, release } = setup();
        press(310, 410);
        move(900, 800);
        move(350, 300);
        release(350, 300);
        expect(isFloating()).toBe(false);
        expect(puck.classList.contains('is-floating')).toBe(false);
        expect(puck.style.translate).toBe('');
    });

    it('stays on the page when a drag that floated it is cancelled', () => {
        const { grip, isFloating, move, press } = setup();
        press(310, 410);
        move(900, 800);
        fireEvent.pointerCancel(grip, { clientX: 350, clientY: 300, pointerId: 1 });
        expect(isFloating()).toBe(true);
    });

    it('slides it to a corner of the window', async () => {
        const { puck } = setup();
        fireEvent.click(screen.getByRole('button', { name: 'Top left' }));
        // it floats where it is, then slides on the next frame
        expect(puck.style.translate).toBe('200px 200px');
        await waitFor(() => expect(puck.style.translate).toBe('-100px -200px'));
    });

    it('takes it onto the page and back from the panel’s button, where it is', () => {
        const { isFloating, puck } = setup();
        fireEvent.click(screen.getByRole('button', { name: 'Take it onto the page' }));
        expect(isFloating()).toBe(true);
        expect(puck.style.translate).toBe('200px 200px');
        fireEvent.click(screen.getByRole('button', { name: 'Put it back' }));
        expect(isFloating()).toBe(false);
        expect(puck.style.translate).toBe('');
    });

    it('floats it into the window when the page has scrolled it out of sight', () => {
        const { puck } = setup();
        DOCKED = { left: 2000, top: 1500 };
        fireEvent.click(screen.getByRole('button', { name: 'Take it onto the page' }));
        // the window’s bottom right, from the stage’s top left
        expect(puck.style.translate).toBe('1340px 700px');
    });
});
