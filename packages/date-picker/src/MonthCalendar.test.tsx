// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import userEvent from '@testing-library/user-event';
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

    describe('in a locale', () => {
        // February 1985 starts on a Friday
        const FEBRUARY_1985 = 181;

        // what a sighted person reads: the headings, then each week’s days,
        // with '' for a blank cell
        const getHeadings = (container: HTMLElement) =>
            [...container.querySelectorAll('.week-day-item-text')].map(
                (heading) => heading.textContent,
            );
        const getFirstWeek = (container: HTMLElement) =>
            [...container.querySelector('.uktmonthcalendar-month-row')!.children].map(
                (cell) => cell.textContent,
            );
        const getTitle = () => screen.getByRole('heading', { level: 3 }).textContent;
        // each locale’s first weekday heading, from a calendar of its own
        const getFirstHeadings = (locales: Array<string>) =>
            Object.fromEntries(
                locales.map((locale) => {
                    const { container } = render(
                        <MonthCalendar
                            locale={locale}
                            month={FEBRUARY_1985}
                            onChange={noop}
                        />,
                    );
                    const [heading] = getHeadings(container);
                    cleanup();
                    return [locale, heading];
                }),
            );

        // existing consumers pass no locale, and should see today’s English
        // title, day names and grid, with Intl’s short headings
        it('renders en-US by default', () => {
            const { container } = render(
                <MonthCalendar month={FEBRUARY_1985} onChange={noop} />,
            );
            expect(getTitle()).toBe('February 1985');
            expect(getHeadings(container)).toEqual([
                'Sun',
                'Mon',
                'Tue',
                'Wed',
                'Thu',
                'Fri',
                'Sat',
            ]);
            expect(getFirstWeek(container)).toEqual(['', '', '', '', '', '1', '2']);
            expect(
                screen.getByRole('button', { name: 'Tuesday, February 12, 1985' })
                    .textContent,
            ).toBe('12');
        });

        // French weeks start on Monday, so the headings rotate and Friday the
        // 1st has four blank cells before it rather than five
        it('starts the week, and names the month and days, as fr-FR does', () => {
            const { container } = render(
                <MonthCalendar locale="fr-FR" month={FEBRUARY_1985} onChange={noop} />,
            );
            expect(getTitle()).toBe('février 1985');
            expect(getHeadings(container)).toEqual([
                'lun.',
                'mar.',
                'mer.',
                'jeu.',
                'ven.',
                'sam.',
                'dim.',
            ]);
            expect(getFirstWeek(container)).toEqual(['', '', '', '', '1', '2', '3']);
            expect(
                screen.getByRole('button', { name: 'mardi 12 février 1985' }).textContent,
            ).toBe('12');
        });

        // th-TH’s default calendar is Buddhist, which would call 1985 the year
        // 2528 over a grid laid out in Gregorian months
        it('counts years in the Gregorian calendar, whatever the locale’s default', () => {
            render(
                <MonthCalendar locale="th-TH" month={FEBRUARY_1985} onChange={noop} />,
            );
            expect(getTitle()).toBe('กุมภาพันธ์ 1985');
            expect(
                screen.getByRole('button', { name: 'วันอังคารที่ 12 กุมภาพันธ์ 1985' }),
            ).toBeTruthy();
        });

        // ar-EG writes Arabic-Indic digits and starts its week on Saturday,
        // six blank cells before Friday the 1st, and its short weekday names
        // (الأربعاء) fill a day’s column, so its headings are narrow
        it('writes the digits and starts the week as ar-EG does', () => {
            const { container } = render(
                <MonthCalendar locale="ar-EG" month={FEBRUARY_1985} onChange={noop} />,
            );
            expect(getTitle()).toBe('فبراير ١٩٨٥');
            expect(getHeadings(container)[0]).toBe('س');
            expect(getFirstWeek(container)).toEqual(['', '', '', '', '', '', '١']);
            expect(
                screen.getByRole('button', { name: 'الثلاثاء، ١٢ فبراير ١٩٨٥' })
                    .textContent,
            ).toBe('١٢');
        });

        // the languages whose short names overflow a column are listed by
        // language, so every region of one gets narrow headings, and a
        // language not listed keeps short ones
        it('narrows the headings for a language whose short names overflow', () => {
            const { container: thai } = render(
                <MonthCalendar locale="th-TH" month={FEBRUARY_1985} onChange={noop} />,
            );
            expect(getHeadings(thai)[0]).toBe('อา');
            cleanup();
            const { container: saudi } = render(
                <MonthCalendar locale="ar-SA" month={FEBRUARY_1985} onChange={noop} />,
            );
            expect(getHeadings(saudi)[0]).toBe('ح');
            cleanup();
            const { container: hebrew } = render(
                <MonthCalendar locale="he-IL" month={FEBRUARY_1985} onChange={noop} />,
            );
            expect(getHeadings(hebrew)[0]).toBe('יום א׳');
        });

        // the cutoff’s nearest neighbours: Lao, Cantonese and Kyrgyz just
        // reach it, and Cherokee just misses it
        it('narrows the headings of the languages just at the cutoff', () => {
            expect(getFirstHeadings(['lo', 'yue', 'ky', 'chr'])).toEqual({
                chr: 'ᏆᏍᎬ',
                ky: 'Д',
                lo: 'ອາ',
                yue: '日',
            });
        });

        // a region or script can name its days differently from its
        // language’s default: pt-PT’s short names are the full ones
        // (“domingo”) where pt-BR’s (“dom.”) fit, and Kashmiri’s overflow in
        // Devanagari where they fit in Arabic script
        it('chooses the headings by region and script, not just language', () => {
            expect(getFirstHeadings(['pt-PT', 'pt-BR', 'ks', 'ks-Deva'])).toEqual({
                ks: 'آتھوار',
                'ks-Deva': 'अ',
                'pt-BR': 'dom.',
                'pt-PT': 'D',
            });
        });

        // CLDR has no narrow names for some locales whose short names
        // overflow, and Intl falls back to its root names, English initials,
        // which name nothing in Swahili or Yiddish: their own short names are
        // the better heading, overflow and all
        it('keeps short headings where narrow ones would be English initials', () => {
            expect(getFirstHeadings(['sw', 'yi', 'pa-PK', 'bho'])).toEqual({
                bho: 'रबीबार',
                'pa-PK': 'اتوار',
                sw: 'Jumatatu',
                yi: 'מאָנטיק',
            });
        });

        // ja-JP puts the year before the month, which concatenating a month
        // name and a year would get backwards
        it('orders the title’s month and year as the locale does', () => {
            render(
                <MonthCalendar locale="ja-JP" month={FEBRUARY_1985} onChange={noop} />,
            );
            expect(getTitle()).toBe('1985年2月');
        });

        it('starts the week on weekStartsOn, whatever the locale says', () => {
            const { container: monday } = render(
                <MonthCalendar month={FEBRUARY_1985} onChange={noop} weekStartsOn={1} />,
            );
            expect(getHeadings(monday)[0]).toBe('Mon');
            expect(getFirstWeek(monday)).toEqual(['', '', '', '', '1', '2', '3']);
            cleanup();
            const { container: sunday } = render(
                <MonthCalendar
                    locale="fr-FR"
                    month={FEBRUARY_1985}
                    onChange={noop}
                    weekStartsOn={0}
                />,
            );
            expect(getHeadings(sunday)[0]).toBe('dim.');
            expect(getFirstWeek(sunday)).toEqual(['', '', '', '', '', '1', '2']);
        });

        // a weekStartsOn of 7 is Sunday, as Intl numbers it, and one that
        // isn’t a whole number is no day at all, so the locale decides
        it('reads weekStartsOn as a day of the week, and ignores one that isn’t', () => {
            const { container: seven } = render(
                <MonthCalendar month={FEBRUARY_1985} onChange={noop} weekStartsOn={7} />,
            );
            expect(getHeadings(seven)[0]).toBe('Sun');
            expect(getFirstWeek(seven)).toEqual(['', '', '', '', '', '1', '2']);
            cleanup();
            const { container: fraction } = render(
                <MonthCalendar
                    locale="fr-FR"
                    month={FEBRUARY_1985}
                    onChange={noop}
                    weekStartsOn={2.5}
                />,
            );
            expect(getHeadings(fraction)[0]).toBe('lun.');
        });

        // an extension in the tag is the app asking for a first day
        it('starts the week on the day a locale’s fw extension asks for', () => {
            const { container } = render(
                <MonthCalendar
                    locale="en-US-u-fw-mon"
                    month={FEBRUARY_1985}
                    onChange={noop}
                />,
            );
            expect(getHeadings(container)[0]).toBe('Mon');
        });

        // without its era, year -1 (2 BC) would read as the year 2 in any locale
        it('keeps the era of a year before 1', () => {
            const date = new Date(0);
            date.setFullYear(-1, 0, 5);
            render(
                <MonthCalendar
                    locale="fr-FR"
                    month={getMonthFromDate(date)}
                    onChange={noop}
                />,
            );
            expect(getTitle()).toBe('janvier 2 av. J.-C.');
            expect(
                screen.getByRole('button', { name: 'mardi 5 janvier 2 av. J.-C.' }),
            ).toBeTruthy();
        });

        // a screen reader reads the calendar’s Intl text in the language
        // marked on it, which is the locale the text came from: en-US for a
        // tag Intl can’t use
        it('marks its text with the language it is in', () => {
            render(
                <MonthCalendar locale="fr-FR" month={FEBRUARY_1985} onChange={noop} />,
            );
            expect(
                screen.getByRole('heading').closest('[lang]')?.getAttribute('lang'),
            ).toBe('fr-FR');
            cleanup();
            render(<MonthCalendar locale="zz" month={FEBRUARY_1985} onChange={noop} />);
            expect(
                screen.getByRole('heading').closest('[lang]')?.getAttribute('lang'),
            ).toBe('en-US');
        });

        // an engine without Intl.Locale’s week info starts every week on
        // Sunday, which Node, having it, never exercises on its own
        it('starts the week on Sunday where the engine has no week info', () => {
            const prototype = Intl.Locale.prototype;
            const keys = ['getWeekInfo', 'weekInfo'];
            const descriptors = keys.map((key) =>
                Object.getOwnPropertyDescriptor(prototype, key),
            );
            Object.defineProperty(prototype, 'getWeekInfo', {
                configurable: true,
                value: undefined,
            });
            Object.defineProperty(prototype, 'weekInfo', {
                configurable: true,
                get: () => undefined,
            });
            try {
                const { container } = render(
                    <MonthCalendar
                        locale="fr-FR"
                        month={FEBRUARY_1985}
                        onChange={noop}
                    />,
                );
                expect(getHeadings(container)[0]).toBe('dim.');
                expect(getFirstWeek(container)).toEqual(['', '', '', '', '', '1', '2']);
            } finally {
                keys.forEach((key, index) => {
                    const descriptor = descriptors[index];
                    if (descriptor == null) {
                        Reflect.deleteProperty(prototype, key);
                    } else {
                        Object.defineProperty(prototype, key, descriptor);
                    }
                });
            }
        });

        // Intl throws on a malformed tag, and on a tag it has no data for
        // would fall back to the runtime’s locale, which can differ between
        // the server that prerenders and the browser that hydrates
        it('falls back to en-US for a locale it can’t use', () => {
            for (const locale of ['en_US', 'zz']) {
                const { container } = render(
                    <MonthCalendar
                        locale={locale}
                        month={FEBRUARY_1985}
                        onChange={noop}
                    />,
                );
                expect(getTitle()).toBe('February 1985');
                expect(getFirstWeek(container)).toEqual(['', '', '', '', '', '1', '2']);
                cleanup();
            }
        });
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

    describe('with a date-only dateStart or dateEnd', () => {
        afterEach(() => {
            vi.unstubAllEnvs();
        });

        const JANUARY_2024 = 648;

        const getDayClasses = (day: number) =>
            [
                ...screen.getByRole('button', {
                    name: new RegExp(`, January ${day}, 2024$`),
                }).classList,
            ].filter((name) => name !== 'uktmonthcalendar-month-day-item');

        // west of UTC, UTC midnight is the evening before; east of it, the
        // morning of the same day
        for (const timeZone of ['America/Los_Angeles', 'Asia/Tokyo', 'UTC']) {
            it(`marks that calendar day in ${timeZone}`, () => {
                vi.stubEnv('TZ', timeZone);
                render(
                    <MonthCalendar
                        dateEnd="2024-01-20"
                        dateStart="2024-01-15"
                        isRange
                        month={JANUARY_2024}
                    />,
                );
                expect(getDayClasses(14)).toEqual([]);
                expect(getDayClasses(15)).toEqual(['start-date']);
                expect(getDayClasses(16)).toEqual(['is-selected']);
                expect(getDayClasses(20)).toEqual(['end-date']);
                expect(getDayClasses(21)).toEqual([]);
            });
        }

        it('marks the 1st of the month, not the last day of the month before', () => {
            vi.stubEnv('TZ', 'America/Los_Angeles');
            render(<MonthCalendar dateStart="2024-01-01" month={JANUARY_2024} />);
            expect(getDayClasses(1)).toEqual(['start-date']);
        });

        for (const date of ['2024-01', '2024', '+002024-01', '+002024']) {
            it(`reads ${date}, with no day, as the 1st of the month`, () => {
                vi.stubEnv('TZ', 'America/Los_Angeles');
                render(<MonthCalendar dateStart={date} month={JANUARY_2024} />);
                expect(getDayClasses(1)).toEqual(['start-date']);
            });
        }

        it('reads an expanded year (±YYYYYY) the same way', () => {
            vi.stubEnv('TZ', 'America/Los_Angeles');
            render(<MonthCalendar dateStart="+002024-01-15" month={JANUARY_2024} />);
            expect(getDayClasses(15)).toEqual(['start-date']);
        });

        it('still reads a time with an offset in that offset', () => {
            // 00:00 UTC on the 15th is 16:00 on the 14th in Los Angeles
            vi.stubEnv('TZ', 'America/Los_Angeles');
            render(
                <MonthCalendar dateStart="2024-01-15T00:00:00Z" month={JANUARY_2024} />,
            );
            expect(getDayClasses(14)).toEqual(['start-date']);
        });

        it('marks nothing for an invalid date-only string', () => {
            render(<MonthCalendar dateStart="2024-13-45" month={JANUARY_2024} />);
            expect(
                screen
                    .getAllByRole('button')
                    .filter((button) => button.classList.contains('start-date')),
            ).toEqual([]);
        });

        it('marks nothing for a day its month does not have', () => {
            // Date reads 2024-02-31 as March 2
            render(<MonthCalendar dateStart="2024-02-31" month={JANUARY_2024 + 2} />);
            expect(
                screen
                    .getAllByRole('button')
                    .filter((button) => button.classList.contains('start-date')),
            ).toEqual([]);
        });
    });

    describe('with onChangeMonth', () => {
        it('asks for the same month in the year typed in its title', async () => {
            const user = userEvent.setup();
            const handleChangeMonth = vi.fn<(month: number) => void>();
            render(
                <MonthCalendar
                    month={181}
                    onChange={noop}
                    onChangeMonth={handleChangeMonth}
                />,
            );
            await user.click(screen.getByRole('button', { name: '1985' }));
            await user.keyboard('1962{Enter}');
            // February 1962
            expect(handleChangeMonth).toHaveBeenCalledWith(
                getMonthFromDate(new Date(1962, 1)),
            );
        });

        it('keeps the year as text without onChangeMonth, or with a title', () => {
            const { rerender } = render(<MonthCalendar month={181} onChange={noop} />);
            expect(screen.queryByRole('button', { name: '1985' })).toBeNull();
            rerender(
                <MonthCalendar
                    month={181}
                    onChange={noop}
                    onChangeMonth={noop}
                    title="Pick a day"
                />,
            );
            expect(screen.queryByRole('button', { name: '1985' })).toBeNull();
            expect(screen.getByRole('heading', { level: 3 }).textContent).toBe(
                'Pick a day',
            );
        });

        // the era tells the year 0 from the year 1, as the day names do
        it('names a year before 1 by its era', () => {
            render(
                <MonthCalendar
                    month={(0 - 1970) * 12}
                    onChange={noop}
                    onChangeMonth={noop}
                />,
            );
            expect(screen.getByRole('button', { name: '1 BC' })).toBeTruthy();
        });
    });
});
