// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { SubmitEvent } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import DatePicker from './DatePicker.js';
import { getMonthFromDate } from './utils.js';

const noop = () => {}; // eslint-disable-line no-empty-function

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

const getMonthTitles = () =>
    screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);

// the month and year of each calendar, as its first day is named
const getMonthsShown = () =>
    screen
        .getAllByRole('button', { name: /^\w+, \w+ 1, -?\d+$/ })
        .map((day) => day.getAttribute('aria-label')!.replace(/^\w+, (\w+) 1, /, '$1 '));

const JANUARY_2024 = getMonthFromDate(new Date(2024, 0, 1));
const MARCH_2026 = getMonthFromDate(new Date(2026, 2, 1));
const MAY_2027 = getMonthFromDate(new Date(2027, 4, 1));
const SEPTEMBER_2027 = getMonthFromDate(new Date(2027, 8, 1));

describe('DatePicker.tsx', () => {
    describe('with default dates', () => {
        afterEach(() => {
            vi.unstubAllEnvs();
        });

        type Payload = { dateEnd?: null | string; dateStart: string };

        const clickDay = (day: number) => {
            fireEvent.click(
                screen.getByRole('button', {
                    name: new RegExp(`, January ${day}, 2024$`),
                }),
            );
        };

        for (const timeZone of ['America/Los_Angeles', 'Asia/Tokyo']) {
            it(`opens on the month of a date-only default in ${timeZone}`, () => {
                vi.stubEnv('TZ', timeZone);
                // UTC midnight on February 1 is still January west of UTC
                render(<DatePicker defaultDateStart="2024-02-01" onChange={noop} />);
                expect(getMonthTitles()).toEqual(['February 2024']);
            });

            it(`reports a date-only default as the local midnight a clicked day is reported as, in ${timeZone}`, () => {
                vi.stubEnv('TZ', timeZone);
                const onChange = vi.fn<(payload: Payload) => void>();
                render(
                    <DatePicker
                        defaultDateStart="2024-01-15"
                        isRange
                        onChange={onChange}
                    />,
                );
                clickDay(20);
                expect(onChange).toHaveBeenLastCalledWith({
                    dateEnd: new Date(2024, 0, 20).toISOString(),
                    dateStart: new Date(2024, 0, 15).toISOString(),
                });
            });
        }

        for (const date of ['2024-01', '2024']) {
            it(`reads a ${date} default, with no day, as the local 1st of the month`, () => {
                vi.stubEnv('TZ', 'America/Los_Angeles');
                const onChange = vi.fn<(payload: Payload) => void>();
                render(
                    <DatePicker defaultDateStart={date} isRange onChange={onChange} />,
                );
                expect(getMonthTitles()).toEqual(['January 2024']);
                clickDay(20);
                expect(onChange).toHaveBeenLastCalledWith({
                    dateEnd: new Date(2024, 0, 20).toISOString(),
                    dateStart: new Date(2024, 0, 1).toISOString(),
                });
            });
        }

        it('reports a default with a time of day as that day’s local midnight', () => {
            vi.stubEnv('TZ', 'America/Los_Angeles');
            const onChange = vi.fn<(payload: Payload) => void>();
            render(
                <DatePicker
                    defaultDateStart="2024-01-15T15:30:00"
                    isRange
                    onChange={onChange}
                />,
            );
            // the same day as the default is not before it, so it becomes the end
            clickDay(15);
            expect(onChange).toHaveBeenLastCalledWith({
                dateEnd: new Date(2024, 0, 15).toISOString(),
                dateStart: new Date(2024, 0, 15).toISOString(),
            });
        });

        it('reports a Date or timestamp default as that day’s local midnight', () => {
            vi.stubEnv('TZ', 'Asia/Tokyo');
            const onChange = vi.fn<(payload: Payload) => void>();
            const { unmount } = render(
                <DatePicker
                    defaultDateStart={new Date(2024, 0, 15, 22, 45)}
                    isRange
                    onChange={onChange}
                />,
            );
            clickDay(10);
            // a day before the start swaps them
            expect(onChange).toHaveBeenLastCalledWith({
                dateEnd: new Date(2024, 0, 15).toISOString(),
                dateStart: new Date(2024, 0, 10).toISOString(),
            });
            unmount();
            render(
                <DatePicker
                    defaultDateStart={new Date(2024, 0, 15, 22, 45).getTime()}
                    isRange
                    onChange={onChange}
                />,
            );
            clickDay(20);
            expect(onChange).toHaveBeenLastCalledWith({
                dateEnd: new Date(2024, 0, 20).toISOString(),
                dateStart: new Date(2024, 0, 15).toISOString(),
            });
        });

        it('opens on the month of a date-only default end with showEndInitially', () => {
            vi.stubEnv('TZ', 'America/Los_Angeles');
            render(
                <DatePicker
                    defaultDateEnd="2024-03-01"
                    defaultDateStart="2024-01-15"
                    onChange={noop}
                    showEndInitially
                />,
            );
            expect(getMonthTitles()).toEqual(['March 2024']);
        });

        it('treats a default for a day its month does not have as no date', () => {
            const onChange = vi.fn<(payload: Payload) => void>();
            render(
                <DatePicker
                    defaultDateStart="2024-02-31"
                    initialMonth={JANUARY_2024}
                    isRange
                    onChange={onChange}
                />,
            );
            clickDay(20);
            expect(onChange).toHaveBeenLastCalledWith({
                dateEnd: null,
                dateStart: new Date(2024, 0, 20).toISOString(),
            });
        });

        it('treats an invalid default as no date', () => {
            const onChange = vi.fn<(payload: Payload) => void>();
            render(
                <DatePicker
                    defaultDateStart="not a date"
                    initialMonth={JANUARY_2024}
                    isRange
                    onChange={onChange}
                />,
            );
            clickDay(20);
            expect(onChange).toHaveBeenLastCalledWith({
                dateEnd: null,
                dateStart: new Date(2024, 0, 20).toISOString(),
            });
        });
    });

    it('opens two-up on the last two months when the start date is in the last', () => {
        render(
            <DatePicker
                defaultDateStart="2027-09-14T12:00:00"
                isTwoUp
                monthLimitFirst={MAY_2027}
                monthLimitLast={SEPTEMBER_2027}
                onChange={noop}
            />,
        );
        expect(getMonthTitles()).toEqual(['August 2027', 'September 2027']);
    });

    it('opens two-up on the last two months when the start date is past the last', () => {
        render(
            <DatePicker
                defaultDateStart="2027-12-01T12:00:00"
                isTwoUp
                monthLimitLast={SEPTEMBER_2027}
                onChange={noop}
            />,
        );
        expect(getMonthTitles()).toEqual(['August 2027', 'September 2027']);
    });

    it('stops two-up at the last month', () => {
        render(
            <DatePicker
                defaultDateStart="2027-07-14T12:00:00"
                isTwoUp
                monthLimitLast={SEPTEMBER_2027}
                onChange={noop}
            />,
        );
        expect(getMonthTitles()).toEqual(['July 2027', 'August 2027']);
        fireEvent.click(screen.getByRole('button', { name: 'Next Month' }));
        expect(getMonthTitles()).toEqual(['August 2027', 'September 2027']);
        fireEvent.click(screen.getByRole('button', { name: 'Next Month' }));
        expect(getMonthTitles()).toEqual(['August 2027', 'September 2027']);
    });

    it('opens two-up on the last two months with no date, when today is in the last', () => {
        vi.useFakeTimers({ now: new Date(2027, 8, 14, 12), toFake: ['Date'] });
        render(<DatePicker isTwoUp monthLimitLast={SEPTEMBER_2027} onChange={noop} />);
        expect(getMonthTitles()).toEqual(['August 2027', 'September 2027']);
    });

    it('opens two-up on the last two months from an initialMonth past the last', () => {
        render(
            <DatePicker
                initialMonth={SEPTEMBER_2027 + 3}
                isTwoUp
                monthLimitLast={SEPTEMBER_2027}
                onChange={noop}
            />,
        );
        expect(getMonthTitles()).toEqual(['August 2027', 'September 2027']);
    });

    it('opens one-up on the last month when the start date is past it', () => {
        render(
            <DatePicker
                defaultDateStart="2027-12-01T12:00:00"
                monthLimitLast={SEPTEMBER_2027}
                onChange={noop}
            />,
        );
        expect(getMonthTitles()).toEqual(['September 2027']);
    });

    describe('in a locale', () => {
        // the arrows’ names are the only copy Intl can’t produce
        it('names its arrows in English by default, or as labels says', () => {
            const { rerender } = render(<DatePicker onChange={noop} />);
            expect(screen.getByRole('button', { name: 'Previous Month' })).toBeTruthy();
            expect(screen.getByRole('button', { name: 'Next Month' })).toBeTruthy();
            rerender(
                <DatePicker
                    labels={{
                        nextMonth: 'Mois suivant',
                        previousMonth: 'Mois précédent',
                    }}
                    onChange={noop}
                />,
            );
            expect(screen.getByRole('button', { name: 'Mois précédent' })).toBeTruthy();
            expect(screen.getByRole('button', { name: 'Mois suivant' })).toBeTruthy();
        });

        // a label left out keeps its English default
        it('keeps the default for a label it isn’t given', () => {
            render(<DatePicker labels={{ nextMonth: 'Mois suivant' }} onChange={noop} />);
            expect(screen.getByRole('button', { name: 'Previous Month' })).toBeTruthy();
        });

        it('names its months, and the days in both, in the locale', () => {
            render(
                <DatePicker
                    initialMonth={MAY_2027}
                    isTwoUp
                    locale="de-DE"
                    onChange={noop}
                />,
            );
            expect(getMonthTitles()).toEqual(['Mai 2027', 'Juni 2027']);
            expect(
                screen.getByRole('button', { name: 'Dienstag, 15. Juni 2027' }),
            ).toBeTruthy();
        });

        // English abbreviations come from Intl too, which spells September “Sep”
        it('abbreviates its months as the locale does', () => {
            const { rerender } = render(
                <DatePicker
                    initialMonth={SEPTEMBER_2027}
                    isTwoUp
                    onChange={noop}
                    useMonthAbbreviations
                />,
            );
            expect(getMonthTitles()).toEqual(['Sep 2027', 'Oct 2027']);
            rerender(
                <DatePicker
                    initialMonth={SEPTEMBER_2027}
                    isTwoUp
                    locale="fr-FR"
                    onChange={noop}
                    useMonthAbbreviations
                />,
            );
            expect(getMonthTitles()).toEqual(['sept. 2027', 'oct. 2027']);
        });

        // ja-JP puts the year first in an abbreviated title as in a full one
        it('orders an abbreviated title’s month and year as the locale does', () => {
            render(
                <DatePicker
                    initialMonth={SEPTEMBER_2027}
                    locale="ja-JP"
                    onChange={noop}
                    useMonthAbbreviations
                />,
            );
            expect(getMonthTitles()).toEqual(['2027年9月']);
        });
    });

    describe('year input', () => {
        const FEBRUARY_1985 = '1985-02-12T12:00:00';

        // click the year in a month’s title, which turns it into a field
        async function editYear(user: ReturnType<typeof userEvent.setup>, year: string) {
            await user.click(screen.getByRole('button', { name: year }));
            return screen.getByRole('spinbutton', { name: 'year' });
        }

        it('moves to the year typed in a month’s title, keeping the month', async () => {
            const user = userEvent.setup();
            render(<DatePicker defaultDateStart={FEBRUARY_1985} onChange={noop} />);
            const field = await editYear(user, '1985');
            expect(field).toBe(document.activeElement);
            await user.keyboard('1962{Enter}');
            expect(getMonthTitles()).toEqual(['February 1962']);
            // Enter hands focus back to the year, now named for the new one
            expect(screen.getByRole('button', { name: '1962' })).toBe(
                document.activeElement,
            );
        });

        it('reaches the year from the keyboard', async () => {
            const user = userEvent.setup();
            render(<DatePicker defaultDateStart={FEBRUARY_1985} onChange={noop} />);
            await user.tab(); // Previous Month
            await user.tab(); // Next Month
            await user.tab();
            expect(screen.getByRole('button', { name: '1985' })).toBe(
                document.activeElement,
            );
            await user.keyboard('{Enter}');
            const field = screen.getByRole('spinbutton', { name: 'year' });
            expect(field).toBe(document.activeElement);
            expect(field.getAttribute('aria-valuenow')).toBe('1985');
            await user.keyboard('1990{Enter}');
            expect(getMonthTitles()).toEqual(['February 1990']);
        });

        it('commits a typed year when the field loses focus', async () => {
            const user = userEvent.setup();
            render(<DatePicker defaultDateStart={FEBRUARY_1985} onChange={noop} />);
            await editYear(user, '1985');
            await user.keyboard('1962');
            await user.tab();
            expect(getMonthTitles()).toEqual(['February 1962']);
        });

        it('discards a typed year on Escape', async () => {
            const user = userEvent.setup();
            render(<DatePicker defaultDateStart={FEBRUARY_1985} onChange={noop} />);
            await editYear(user, '1985');
            await user.keyboard('1962{Escape}');
            expect(getMonthTitles()).toEqual(['February 1985']);
            expect(screen.getByRole('button', { name: '1985' })).toBe(
                document.activeElement,
            );
        });

        it('steps the year with the arrow keys, by ten with Shift or Page Up and Down', async () => {
            const user = userEvent.setup();
            render(<DatePicker defaultDateStart={FEBRUARY_1985} onChange={noop} />);
            const field = await editYear(user, '1985');
            // the calendar follows each step, before anything is committed
            await user.keyboard('{ArrowUp}');
            expect(getMonthsShown()).toEqual(['February 1986']);
            expect((field as HTMLInputElement).value).toBe('1986');
            await user.keyboard('{Shift>}{ArrowUp}{/Shift}');
            expect(getMonthsShown()).toEqual(['February 1996']);
            await user.keyboard('{ArrowDown}');
            expect(getMonthsShown()).toEqual(['February 1995']);
            await user.keyboard('{PageDown}');
            expect(getMonthsShown()).toEqual(['February 1985']);
            await user.keyboard('{PageUp}{Enter}');
            expect(getMonthsShown()).toEqual(['February 1995']);
        });

        it('puts the calendar back where it was on Escape after stepping', async () => {
            const user = userEvent.setup();
            render(<DatePicker defaultDateStart={FEBRUARY_1985} onChange={noop} />);
            await editYear(user, '1985');
            await user.keyboard('{ArrowUp}{ArrowUp}');
            expect(getMonthsShown()).toEqual(['February 1987']);
            await user.keyboard('{Escape}');
            expect(getMonthsShown()).toEqual(['February 1985']);
        });

        it('steps on from a year typed but not yet committed', async () => {
            const user = userEvent.setup();
            render(<DatePicker defaultDateStart={FEBRUARY_1985} onChange={noop} />);
            await editYear(user, '1985');
            await user.keyboard('2000{ArrowUp}');
            expect(getMonthsShown()).toEqual(['February 2001']);
        });

        // a screen reader reads the field’s value from these, so they follow
        // what’s typed, not the year the calendar shows until it’s committed
        it('reports the year typed as the field’s value', async () => {
            const user = userEvent.setup();
            render(<DatePicker defaultDateStart={FEBRUARY_1985} onChange={noop} />);
            const field = await editYear(user, '1985');
            await user.keyboard('1962');
            expect(field.getAttribute('aria-valuenow')).toBe('1962');
            expect(field.getAttribute('aria-valuetext')).toBe('1962');
            // a year Date can’t hold has a number but no text
            await user.clear(field);
            await user.keyboard('9999999');
            expect(field.getAttribute('aria-valuenow')).toBe('9999999');
            expect(field.getAttribute('aria-valuetext')).toBeNull();
            // and what isn’t a year has neither
            await user.clear(field);
            await user.keyboard('abc');
            expect(field.getAttribute('aria-valuenow')).toBeNull();
            expect(field.getAttribute('aria-valuetext')).toBeNull();
            // stepping goes on from the calendar’s year again
            await user.clear(field);
            await user.keyboard('{ArrowUp}');
            expect(field.getAttribute('aria-valuenow')).toBe('1986');
        });

        // what can be typed in a text field, beyond a plain year
        it.each([
            ['letters', 'abc'],
            ['nothing', ''],
            ['a fraction', '1962.5'],
            ['a number with a unit', '1962px'],
        ])('keeps the year for %s', async (_, typed) => {
            const user = userEvent.setup();
            render(<DatePicker defaultDateStart={FEBRUARY_1985} onChange={noop} />);
            const field = await editYear(user, '1985');
            await user.clear(field);
            if (typed) await user.keyboard(typed);
            await user.keyboard('{Enter}');
            expect(getMonthTitles()).toEqual(['February 1985']);
        });

        // full-width digits are what a Japanese IME types for numbers
        it('reads a year typed in full-width digits, or with spaces around it', async () => {
            const user = userEvent.setup();
            render(<DatePicker defaultDateStart={FEBRUARY_1985} onChange={noop} />);
            await editYear(user, '1985');
            await user.keyboard('１９６２{Enter}');
            expect(getMonthTitles()).toEqual(['February 1962']);
            await editYear(user, '1962');
            await user.keyboard(' 1970 {Enter}');
            expect(getMonthTitles()).toEqual(['February 1970']);
        });

        // a dialog or popover the picker is in would close on an Escape that
        // reached it; document is past any container it could be in
        it('keeps Escape from the picker’s container', async () => {
            const user = userEvent.setup();
            const handleKeyDown = vi.fn<(key: string) => void>();
            const listener = (event: KeyboardEvent) => handleKeyDown(event.key);
            document.addEventListener('keydown', listener);
            try {
                render(<DatePicker defaultDateStart={FEBRUARY_1985} onChange={noop} />);
                await editYear(user, '1985');
                await user.keyboard('{Escape}');
                expect(handleKeyDown).not.toHaveBeenCalledWith('Escape');
            } finally {
                document.removeEventListener('keydown', listener);
            }
        });

        // fireEvent, because user-event has no composition events
        it('leaves an Enter an IME is composing alone', async () => {
            const user = userEvent.setup();
            render(<DatePicker defaultDateStart={FEBRUARY_1985} onChange={noop} />);
            const field = await editYear(user, '1985');
            await user.keyboard('1962');
            fireEvent.keyDown(field, { isComposing: true, key: 'Enter' });
            expect(screen.queryByRole('spinbutton')).toBe(field);
            expect(getMonthsShown()).toEqual(['February 1985']);
        });

        // Alt, Ctrl and Meta with an arrow are the browser’s or the OS’s keys
        it.each(['Alt', 'Control', 'Meta'])(
            'leaves %s+↑ to the field',
            async (modifier) => {
                const user = userEvent.setup();
                render(<DatePicker defaultDateStart={FEBRUARY_1985} onChange={noop} />);
                const field = await editYear(user, '1985');
                await user.keyboard(`{${modifier}>}{ArrowUp}{/${modifier}}`);
                expect((field as HTMLInputElement).value).toBe('1985');
                expect(getMonthsShown()).toEqual(['February 1985']);
            },
        );

        it('doesn’t submit the form it’s in when Enter commits a year', async () => {
            const user = userEvent.setup();
            const handleSubmit = vi.fn<(event: SubmitEvent) => void>((event) =>
                event.preventDefault(),
            );
            render(
                <form onSubmit={handleSubmit}>
                    <DatePicker defaultDateStart={FEBRUARY_1985} onChange={noop} />
                    <button type="submit">Save</button>
                </form>,
            );
            await editYear(user, '1985');
            await user.keyboard('1962{Enter}');
            expect(getMonthTitles()).toEqual(['February 1962']);
            expect(handleSubmit).not.toHaveBeenCalled();
        });

        it('moves to a year from 0 to 99 as that year', async () => {
            const user = userEvent.setup();
            const handleChange = vi.fn<(payload: { dateStart: string }) => void>();
            render(
                <DatePicker defaultDateStart={FEBRUARY_1985} onChange={handleChange} />,
            );
            await editYear(user, '1985');
            await user.keyboard('45{Enter}');
            expect(getMonthTitles()).toEqual(['February 45']);
            await user.click(
                screen.getByRole('button', { name: 'Sunday, February 12, 45' }),
            );
            const date = new Date(handleChange.mock.calls[0][0].dateStart);
            expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([
                45, 1, 12,
            ]);
            await editYear(user, '45');
            await user.keyboard('100{Enter}');
            await editYear(user, '100');
            await user.keyboard('{ArrowDown}{Enter}');
            expect(getMonthTitles()).toEqual(['February 99']);
        });

        describe('with month limits', () => {
            it('keeps the month inside the limits for a year that reaches past them', async () => {
                const user = userEvent.setup();
                render(
                    <DatePicker
                        defaultDateStart="2026-11-14T12:00:00"
                        monthLimitFirst={MARCH_2026}
                        monthLimitLast={SEPTEMBER_2027}
                        onChange={noop}
                    />,
                );
                await editYear(user, '2026');
                await user.keyboard('2027{Enter}');
                expect(getMonthTitles()).toEqual(['September 2027']);
                // a year before the first is the first, in the month shown
                await editYear(user, '2027');
                await user.keyboard('2020{Enter}');
                expect(getMonthTitles()).toEqual(['September 2026']);
            });

            it('steps no further than the years the limits allow', async () => {
                const user = userEvent.setup();
                render(
                    <DatePicker
                        defaultDateStart="2026-11-14T12:00:00"
                        monthLimitFirst={MARCH_2026}
                        monthLimitLast={SEPTEMBER_2027}
                        onChange={noop}
                    />,
                );
                const field = await editYear(user, '2026');
                expect(field.getAttribute('aria-valuemin')).toBe('2026');
                expect(field.getAttribute('aria-valuemax')).toBe('2027');
                await user.keyboard('{ArrowUp}{ArrowUp}');
                expect((field as HTMLInputElement).value).toBe('2027');
                expect(getMonthsShown()).toEqual(['September 2027']);
                await user.keyboard('{Shift>}{ArrowDown}{/Shift}');
                expect((field as HTMLInputElement).value).toBe('2026');
                expect(getMonthsShown()).toEqual(['September 2026']);
            });

            it('leaves the year as text when the limits allow only one', () => {
                render(
                    <DatePicker
                        defaultDateStart="2027-06-14T12:00:00"
                        monthLimitFirst={MAY_2027}
                        monthLimitLast={SEPTEMBER_2027}
                        onChange={noop}
                    />,
                );
                const [title] = screen.getAllByRole('heading', { level: 3 });
                expect(title.textContent).toBe('June 2027');
                expect(within(title).queryByRole('button')).toBeNull();
            });
        });

        describe('two-up', () => {
            it('keeps the months side by side when either one’s year changes', async () => {
                const user = userEvent.setup();
                render(
                    <DatePicker
                        defaultDateStart="2026-12-14T12:00:00"
                        isTwoUp
                        onChange={noop}
                    />,
                );
                expect(getMonthTitles()).toEqual(['December 2026', 'January 2027']);
                await editYear(user, '2027');
                await user.keyboard('2030{Enter}');
                expect(getMonthTitles()).toEqual(['December 2029', 'January 2030']);
                await editYear(user, '2029');
                await user.keyboard('2040{Enter}');
                expect(getMonthTitles()).toEqual(['December 2040', 'January 2041']);
            });

            it('keeps the second month inside the limits, and the first beside it', async () => {
                const user = userEvent.setup();
                render(
                    <DatePicker
                        defaultDateStart="2026-11-14T12:00:00"
                        isTwoUp
                        monthLimitFirst={MARCH_2026}
                        monthLimitLast={SEPTEMBER_2027}
                        onChange={noop}
                    />,
                );
                const [, second] = screen.getAllByRole('button', { name: '2026' });
                await user.click(second);
                await user.keyboard('2027{Enter}');
                expect(getMonthTitles()).toEqual(['August 2027', 'September 2027']);
            });

            it('keeps the first month at its limit when the second’s year goes before it', async () => {
                const user = userEvent.setup();
                render(
                    <DatePicker
                        defaultDateStart="2027-02-14T12:00:00"
                        isTwoUp
                        monthLimitFirst={MARCH_2026}
                        monthLimitLast={SEPTEMBER_2027}
                        onChange={noop}
                    />,
                );
                const [, second] = screen.getAllByRole('button', { name: '2027' });
                await user.click(second);
                await user.keyboard('2026{Enter}');
                expect(getMonthTitles()).toEqual(['March 2026', 'April 2026']);
            });

            // the implicit limits that keep two months inside Date’s range
            // aren’t limits to tell a screen reader about
            it('gives neither field a minimum or maximum with no limits', async () => {
                const user = userEvent.setup();
                render(
                    <DatePicker
                        defaultDateStart="2026-12-14T12:00:00"
                        isTwoUp
                        onChange={noop}
                    />,
                );
                for (const year of ['2026', '2027']) {
                    const field = await editYear(user, year);
                    expect(field.getAttribute('aria-valuemin')).toBeNull();
                    expect(field.getAttribute('aria-valuemax')).toBeNull();
                    await user.keyboard('{Escape}');
                }
            });

            // the first month Date can show is January 271821 BC, and with no
            // limits the second month’s year can still only go as far back as
            // leaves the first one there
            it('keeps the first month in range when the second’s year is the first year', async () => {
                const user = userEvent.setup();
                render(
                    <DatePicker
                        defaultDateStart="2026-12-14T12:00:00"
                        isTwoUp
                        onChange={noop}
                    />,
                );
                await editYear(user, '2027');
                await user.keyboard('-999999{Enter}');
                expect(getMonthTitles()).toEqual([
                    'January 271821 BC',
                    'February 271821 BC',
                ]);
            });

            // and the last is December 275759, which the second month can’t pass
            it('keeps the second month in range when the first’s year is the last year', async () => {
                const user = userEvent.setup();
                render(
                    <DatePicker
                        defaultDateStart="2026-12-14T12:00:00"
                        isTwoUp
                        onChange={noop}
                    />,
                );
                await editYear(user, '2026');
                await user.keyboard('999999{Enter}');
                expect(getMonthTitles()).toEqual(['November 275759', 'December 275759']);
            });
        });

        it('abbreviates the month beside the year', () => {
            render(
                <DatePicker
                    defaultDateStart={FEBRUARY_1985}
                    onChange={noop}
                    useMonthAbbreviations
                />,
            );
            expect(getMonthTitles()).toEqual(['Feb 1985']);
            expect(screen.getByRole('button', { name: '1985' })).toBeTruthy();
        });

        describe('in a locale', () => {
            // ja-JP puts the year first, with 年 after it outside the button
            it('keeps the year where the locale puts it in the title', async () => {
                const user = userEvent.setup();
                render(
                    <DatePicker
                        defaultDateStart={FEBRUARY_1985}
                        locale="ja-JP"
                        onChange={noop}
                    />,
                );
                expect(getMonthTitles()).toEqual(['1985年2月']);
                await user.click(screen.getByRole('button', { name: '1985' }));
                const field = screen.getByRole('spinbutton', { name: '年' });
                expect(field.getAttribute('aria-valuetext')).toBe('1985年');
                await user.keyboard('1990{Enter}');
                expect(getMonthTitles()).toEqual(['1990年2月']);
            });

            // ar-EG writes ١٩٨٥, and an Arabic keyboard types those digits
            it('shows and reads the year in the locale’s digits', async () => {
                const user = userEvent.setup();
                render(
                    <DatePicker
                        defaultDateStart={FEBRUARY_1985}
                        locale="ar-EG"
                        onChange={noop}
                    />,
                );
                await user.click(screen.getByRole('button', { name: '١٩٨٥' }));
                const field = screen.getByRole<HTMLInputElement>('spinbutton', {
                    name: 'السنة',
                });
                expect(field.value).toBe('١٩٨٥');
                await user.keyboard('{ArrowUp}');
                expect(field.value).toBe('١٩٨٦');
                await user.keyboard('١٩٩٠{Enter}');
                expect(getMonthTitles()).toEqual(['فبراير ١٩٩٠']);
                // and ASCII digits, which a Latin keyboard types
                await user.click(screen.getByRole('button', { name: '١٩٩٠' }));
                await user.keyboard('2001{Enter}');
                expect(getMonthTitles()).toEqual(['فبراير ٢٠٠١']);
            });

            // before the year 1 the era is part of the year, wherever the locale puts it
            it('puts the era in the year’s button', () => {
                const FEBRUARY_1_BC = getMonthFromDate(new Date(1985, 1, 1)) - 1985 * 12;
                const { rerender } = render(
                    <DatePicker initialMonth={FEBRUARY_1_BC} onChange={noop} />,
                );
                expect(getMonthTitles()).toEqual(['February 1 BC']);
                expect(screen.getByRole('button', { name: '1 BC' })).toBeTruthy();
                rerender(
                    <DatePicker
                        initialMonth={FEBRUARY_1_BC}
                        locale="ja-JP"
                        onChange={noop}
                    />,
                );
                expect(getMonthTitles()).toEqual(['紀元前1年2月']);
                expect(screen.getByRole('button', { name: '紀元前1' })).toBeTruthy();
                // tr-TR puts the month between the era and the year, so the
                // era stays in the title’s text
                rerender(
                    <DatePicker
                        initialMonth={FEBRUARY_1_BC}
                        locale="tr-TR"
                        onChange={noop}
                    />,
                );
                expect(getMonthTitles()).toEqual(['MÖ Şubat 1']);
                expect(screen.getByRole('button', { name: '1' })).toBeTruthy();
            });
        });
    });
});
