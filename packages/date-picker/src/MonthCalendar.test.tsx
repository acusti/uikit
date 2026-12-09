// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import MonthCalendar from './MonthCalendar.js';
import { getMonthFromDate } from './utils.js';

const noop = () => {}; // eslint-disable-line no-empty-function

afterEach(cleanup);

describe('MonthCalendar.tsx', () => {
    it('renders a calendar for the current month', () => {
        const currentMonth = getMonthFromDate(new Date());
        render(<MonthCalendar month={currentMonth} onChange={noop} />);

        // Check that the calendar renders with day buttons
        const buttons = screen.getAllByRole('button');
        expect(buttons.length).toBeGreaterThan(0);
    });

    // February 1985 starts on a Friday and ends on a Thursday: five blank
    // cells before the 1st and two after the 28th, which aren’t days to pick
    it('gives each day in the month a button named for it, and no others', () => {
        render(<MonthCalendar month={181} onChange={noop} />);
        const weekdays = [
            'Friday',
            'Saturday',
            'Sunday',
            'Monday',
            'Tuesday',
            'Wednesday',
            'Thursday',
        ];
        expect(screen.getAllByRole('button')).toEqual(
            Array.from({ length: 28 }, (_, index) =>
                screen.getByRole('button', {
                    name: `${weekdays[index % 7]}, February ${index + 1}, 1985`,
                }),
            ),
        );
    });

    it('names a day by its full date, and still shows only its number', () => {
        render(<MonthCalendar month={181} onChange={noop} />);
        const day = screen.getByRole('button', { name: 'Tuesday, February 12, 1985' });
        expect(day.textContent).toBe('12');
    });

    it('applies is-today class to current day when showing current month', () => {
        const today = new Date();
        const currentMonth = getMonthFromDate(today);
        const todayDay = today.getDate();

        render(<MonthCalendar month={currentMonth} onChange={noop} />);

        // Find the button with today's date and verify it has the is-today class
        const todayButton = screen.getByRole('button', {
            name: new RegExp(` ${todayDay}, ${today.getFullYear()}$`),
        });
        expect(todayButton).toBeDefined();
        expect(todayButton.classList.contains('is-today')).toBe(true);
    });

    it('does not apply is-today class when showing a different month', () => {
        // Use February 1985 (month 181 from the story)
        render(<MonthCalendar month={181} onChange={noop} />);

        const dayButtons = screen.getAllByRole('button');

        // None of the buttons should have is-today class since we're showing a past month
        dayButtons.forEach((button) => {
            expect(button.classList.contains('is-today')).toBe(false);
        });
    });

    it('maintains is-today class with other classes when date is selected', () => {
        const today = new Date();
        const currentMonth = getMonthFromDate(today);
        const todayISO = today.toISOString();

        render(
            <MonthCalendar dateStart={todayISO} month={currentMonth} onChange={noop} />,
        );

        const todayButton = screen.getByRole('button', {
            name: new RegExp(` ${today.getDate()}, ${today.getFullYear()}$`),
        });
        expect(todayButton.classList.contains('is-today')).toBe(true);
        expect(todayButton.classList.contains('start-date')).toBe(true);
    });

    describe('in a calendar rendered on a server in another time zone', () => {
        afterEach(() => {
            vi.unstubAllEnvs();
        });

        // March 2027
        const month = getMonthFromDate(new Date(2027, 2, 15));

        it('marks each day with its calendar date, whatever the time zone', () => {
            vi.stubEnv('TZ', 'America/Los_Angeles');
            render(<MonthCalendar month={month} onChange={noop} />);
            expect(
                screen.getByRole('button', { name: 'Saturday, March 20, 2027' }).dataset
                    .date,
            ).toBe('2027-03-20');
        });

        it('keeps the sign of a year before 1', () => {
            const date = new Date(0);
            date.setFullYear(-1, 0, 5);
            date.setHours(0, 0, 0, 0);
            const onChange = vi.fn<(picked: string) => void>();
            render(<MonthCalendar month={getMonthFromDate(date)} onChange={onChange} />);
            // without its era, year -1 (2 BC) would read as the year 2
            const day = screen.getByRole('button', { name: 'Tuesday, January 5, 2 BC' });
            expect(day.dataset.date).toBe('-0001-01-05');
            fireEvent.click(day);
            expect(onChange).toHaveBeenCalledWith(date.toISOString());
        });

        it('names the day it shows, whatever time zone the calendar was loaded in', async () => {
            vi.stubEnv('TZ', 'Pacific/Honolulu');
            vi.resetModules();
            const { default: LoadedMonthCalendar } = await import('./MonthCalendar.js');
            vi.stubEnv('TZ', 'UTC');
            render(<LoadedMonthCalendar month={month} onChange={noop} />);
            expect(
                screen.getByRole('button', { name: 'Saturday, March 20, 2027' }).dataset
                    .date,
            ).toBe('2027-03-20');
        });

        // the Azores’ epoch is 23:00 local, and on June 17, 1916 their clocks
        // went from 23:00 straight to midnight
        it('names and marks each day for itself where the clocks skipped an hour', () => {
            vi.stubEnv('TZ', 'Atlantic/Azores');
            render(
                <MonthCalendar
                    month={getMonthFromDate(new Date(1916, 5, 1))}
                    onChange={noop}
                />,
            );
            expect(
                screen.getByRole('button', { name: 'Saturday, June 17, 1916' }).dataset
                    .date,
            ).toBe('1916-06-17');
        });

        // the year 0 has a February 29, where 1900 has none
        it('names and marks a day in a year from 0 to 99 by that year', () => {
            const date = new Date(0);
            date.setFullYear(0, 1, 29);
            render(<MonthCalendar month={getMonthFromDate(date)} onChange={noop} />);
            const day = screen.getByRole('button', {
                name: 'Tuesday, February 29, 1 BC',
            });
            expect(day.dataset.date).toBe('0000-02-29');
        });

        it('reports the day that was clicked, after hydrating server markup', async () => {
            // prerendered on a server in UTC, then hydrated west of UTC, where
            // midnight UTC is the evening before
            vi.stubEnv('TZ', 'UTC');
            const html = renderToString(
                <MonthCalendar isRange month={month} onChange={noop} />,
            );
            vi.stubEnv('TZ', 'America/Los_Angeles');
            const container = document.createElement('div');
            container.innerHTML = html;
            document.body.append(container);
            const onChange = vi.fn<(date: string) => void>();
            const onChangeEndPreview = vi.fn<(date: string) => void>();
            const root = await act(() =>
                hydrateRoot(
                    container,
                    <MonthCalendar
                        isRange
                        month={month}
                        onChange={onChange}
                        onChangeEndPreview={onChangeEndPreview}
                    />,
                ),
            );
            const day = [...container.querySelectorAll('button')].find(
                (button) => button.textContent === '20',
            )!;
            fireEvent.click(day);
            fireEvent.mouseEnter(day);
            const [picked] = onChange.mock.calls[0];
            expect(picked).toBe(new Date(2027, 2, 20).toISOString());
            expect(new Date(picked).getDate()).toBe(20);
            expect(onChangeEndPreview).toHaveBeenCalledWith(picked);
            act(() => {
                root.unmount();
            });
            container.remove();
        });
    });
});
