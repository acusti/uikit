import clsx from 'clsx';
import { Fragment, useId, useSyncExternalStore } from 'react';

import {
    formatDate,
    formatDateToParts,
    formatDayNumber,
    getFirstDayOfWeek,
    getUTCDate,
    getWeekdayFormatName,
    getYearFieldName,
    resolveLocale,
} from './intl.js';
import { parseDate } from './parse-date.js';
import styles from './styles/month-calendar.css?inline';
import {
    getDateFromMonthAndDay,
    getLastDateFromMonth,
    getMonthFromDate,
    getYearFromMonth,
} from './utils.js';
import YearInput, { MONTH_FIRST, MONTH_LAST } from './YearInput.js';

export type Props = {
    className?: string;
    dateEnd?: Date | null | number | string;
    dateEndPreview?: null | string;
    dateStart?: Date | null | number | string;
    isRange?: boolean;
    /**
     * The BCP 47 tag of the locale to name months and days in, and to take
     * the first day of the week from. Defaults to en-US, not the runtime’s
     * locale, so a calendar prerendered on a server hydrates with the same
     * text in the browser.
     */
    locale?: string;
    month: number; // a unique numerical value representing the number of months since jan 1970
    /** the first month the year in the title can go to */
    monthLimitFirst?: number;
    /** the last month the year in the title can go to */
    monthLimitLast?: number;
    onChange?: (date: string) => void;
    onChangeEndPreview?: (date: string) => void;
    /**
     * Called with the month to show when someone changes the year in the
     * title. Passing it makes that year editable, unless the limits allow
     * only one year or a title is passed.
     */
    onChangeMonth?: (month: number) => void;
    /**
     * The month’s title, in place of the one Intl formats. The calendar marks
     * its text as being in locale, so a title passed in should be in it too.
     */
    title?: string;
    /** show “Feb 1985” rather than “February 1985” in the title */
    useMonthAbbreviations?: boolean;
    /**
     * The day the week starts on, from 0 (Sunday) to 6 (Saturday); 7 is
     * Sunday too. Defaults to the locale’s first day of the week, which an
     * engine without Intl.Locale week info reads as Sunday: a prerendered
     * page should pass it so the server and browser agree.
     */
    weekStartsOn?: number;
};

type DateRangeDays = [null | number, null | number, null | number];

const DAYS = Array(7).fill(null);

const pad = (value: number, length: number) => String(value).padStart(length, '0');

// A day’s data-date: its calendar date as YYYY-MM-DD. An ISO time would
// depend on the time zone it was made in, so a calendar rendered on a server
// in UTC and hydrated west of UTC (hydration keeps the server’s attributes)
// would hand the browser midnight UTC: the evening before, locally.
const getDayKey = (date: Date) => {
    const year = date.getFullYear();
    // a year before 1 keeps its sign, as ISO 8601’s expanded years do
    const yearText = year < 0 ? `-${pad(-year, 4)}` : pad(year, 4);
    return `${yearText}-${pad(date.getMonth() + 1, 2)}-${pad(date.getDate(), 2)}`;
};

// a data-date as the ISO time of that day’s local midnight, as onChange reports it
const getISOStringFromDayKey = (key: string) => {
    const match = /^(-?\d+)-(\d{2})-(\d{2})$/.exec(key);
    if (match == null) return null;
    const [year, month, day] = match.slice(1).map(Number);
    const date = new Date(0);
    date.setFullYear(year, month - 1, day);
    date.setHours(0, 0, 0, 0);
    return date.toISOString();
};
const ROOT_CLASS_NAME = 'uktmonthcalendar';

type TitlePart = { type: 'text' | 'year'; value: string };

/**
 * A title’s parts as text and the year, the part that YearInput shows. A
 * year before 1 takes its era too when only literals lie between them (“1
 * BC”, or “紀元前1” in ja-JP), so the year reads the same in the button. In
 * a locale that puts the month between them (“MÖ Şubat 1” in tr-TR), the
 * era stays in the text.
 */
const splitTitleParts = (parts: Array<Intl.DateTimeFormatPart>) => {
    const yearIndex = parts.findIndex((part) => part.type === 'year');
    const eraIndex = parts.findIndex((part) => part.type === 'era');
    let first = yearIndex;
    let last = yearIndex;
    if (eraIndex !== -1) {
        const [from, to] = [Math.min(eraIndex, yearIndex), Math.max(eraIndex, yearIndex)];
        if (parts.slice(from + 1, to).every((part) => part.type === 'literal')) {
            first = from;
            last = to;
        }
    }
    const join = (from: number, to: number) =>
        parts
            .slice(from, to)
            .map((part) => part.value)
            .join('');
    const result: Array<TitlePart> = [];
    if (first > 0) result.push({ type: 'text', value: join(0, first) });
    result.push({ type: 'year', value: join(first, last + 1) });
    if (last < parts.length - 1) {
        result.push({ type: 'text', value: join(last + 1, parts.length) });
    }
    return result;
};

// January 1, 2023 was a Sunday: the weekday headings count on from it
const getWeekdayHeading = (locale: string, day: number) =>
    formatDate(locale, getWeekdayFormatName(locale), getUTCDate(2023, 0, 1 + day));

const isWholeNumber = (value: unknown): value is number => Number.isInteger(value);

// the day the week starts on, 0 (Sunday) to 6, from weekStartsOn if it is a
// whole number and from the locale if not
const getWeekStart = (locale: string, weekStartsOn: number | undefined) =>
    isWholeNumber(weekStartsOn)
        ? ((weekStartsOn % 7) + 7) % 7
        : getFirstDayOfWeek(locale);

// The current date is external state: reading it with useSyncExternalStore
// keeps render pure and lets server and hydration renders agree (no “today”
// until the client takes over) instead of mismatching on clock or timezone.
const subscribeToNothing = () => () => undefined;
const getTodayTime = () => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
};
const getServerTodayTime = () => null;

export default function MonthCalendar({
    className,
    dateEnd,
    dateEndPreview,
    dateStart,
    isRange,
    locale: _locale,
    month: _month,
    monthLimitFirst,
    monthLimitLast,
    onChange,
    onChangeEndPreview,
    onChangeMonth,
    title,
    useMonthAbbreviations,
    weekStartsOn,
}: Props) {
    const locale = resolveLocale(_locale);
    const weekStart = getWeekStart(locale, weekStartsOn);
    const yearDescriptionId = useId();
    const todayTime = useSyncExternalStore(
        subscribeToNothing,
        getTodayTime,
        getServerTodayTime,
    );
    const today = todayTime == null ? null : new Date(todayTime);
    // props.month must be a finite number within safe integer range
    const month = Number.isFinite(_month)
        ? Math.max(Number.MIN_SAFE_INTEGER, Math.min(Number.MAX_SAFE_INTEGER, _month))
        : today == null
          ? 0
          : getMonthFromDate(today);
    const isYearEditable =
        title == null &&
        onChangeMonth != null &&
        getYearFromMonth(monthLimitFirst ?? MONTH_FIRST) <
            getYearFromMonth(monthLimitLast ?? MONTH_LAST);
    // Intl orders the month and year as the locale does (“1985年2月” in ja-JP)
    const titleFormat = useMonthAbbreviations ? 'titleShort' : 'title';
    const titleDate = getDateFromMonthAndDay(month, 1, true);
    title = title ?? formatDate(locale, titleFormat, titleDate);
    const firstDate = getDateFromMonthAndDay(month, 1);
    const totalDays = getLastDateFromMonth(month).getDate();
    // blank cells from the week’s first day to the 1st
    const spacesBeforeFirstDay = (firstDate.getDay() - weekStart + 7) % 7;
    const totalWeeks = Math.ceil((spacesBeforeFirstDay + totalDays) / 7);

    const [dateRangeStartDay, dateRangeEndDay, dateRangeEndPreviewDay]: DateRangeDays = [
        dateStart,
        dateEnd,
        dateEndPreview,
    ].reduce(
        (acc: DateRangeDays, date, index) => {
            if (date != null && !(date instanceof Date)) {
                date = parseDate(date);
            }
            if (date == null || Number.isNaN(date.getTime())) return acc;

            const dateMonth = getMonthFromDate(date);
            if (dateMonth < month) acc[index] = -1;
            else if (dateMonth > month) acc[index] = totalDays + 1;
            else acc[index] = date.getDate();
            if (index === 1) {
                const startDay = acc[index - 1];
                const endDay = acc[index];
                // Ensure that end date is after start date and swap them if not
                if (startDay != null && endDay != null && startDay > endDay) {
                    acc[index - 1] = endDay;
                    acc[index] = startDay;
                }
            }

            return acc;
        },
        [null, null, null],
    );

    const handleClickDay = (event: React.SyntheticEvent<HTMLElement>) => {
        const date = getISOStringFromDayKey(event.currentTarget.dataset.date ?? '');
        if (date != null && onChange) onChange(date);
    };

    const handleMouseEnterDay = (event: React.SyntheticEvent<HTMLElement>) => {
        if (isRange && onChangeEndPreview) {
            const date = getISOStringFromDayKey(event.currentTarget.dataset.date ?? '');
            if (date != null) onChangeEndPreview(date);
        }
    };

    return (
        <Fragment>
            <style href="@acusti/date-picker/MonthCalendar" precedence="medium">
                {styles}
            </style>
            {/* its text comes from Intl in locale (a title passed in should be in
                it too), so a screen reader should read it in that language */}
            <div
                className={clsx(ROOT_CLASS_NAME, className, { 'is-range': isRange })}
                lang={locale}
            >
                <div className={`${ROOT_CLASS_NAME}-month-title`}>
                    {isYearEditable ? (
                        <>
                            <h3 className={`${ROOT_CLASS_NAME}-month-title-text`}>
                                {splitTitleParts(
                                    formatDateToParts(locale, titleFormat, titleDate),
                                ).map((part, index) =>
                                    part.type === 'year' ? (
                                        <YearInput
                                            descriptionId={yearDescriptionId}
                                            key="year"
                                            label={part.value}
                                            locale={locale}
                                            month={month}
                                            monthLimitFirst={monthLimitFirst}
                                            monthLimitLast={monthLimitLast}
                                            onChangeMonth={onChangeMonth}
                                        />
                                    ) : (
                                        <Fragment key={index}>{part.value}</Fragment>
                                    ),
                                )}
                            </h3>
                            {/* outside the heading, so its text stays “February 1985” */}
                            <span hidden id={yearDescriptionId}>
                                {getYearFieldName(locale)}
                            </span>
                        </>
                    ) : (
                        <h3 className={`${ROOT_CLASS_NAME}-month-title-text`}>{title}</h3>
                    )}
                </div>
                {/* hidden from screen readers: each day’s button names its weekday
                    in full, and narrow headings would read as bare letters */}
                <div aria-hidden="true" className={`${ROOT_CLASS_NAME}-month-week`}>
                    {DAYS.map((_, index) => {
                        const day = (weekStart + index) % 7;
                        return (
                            <div className="week-day-item" key={day}>
                                <span className="week-day-item-text">
                                    {getWeekdayHeading(locale, day)}
                                </span>
                            </div>
                        );
                    })}
                </div>
                <div className={`${ROOT_CLASS_NAME}-month-days`}>
                    {Array(totalWeeks)
                        .fill(null)
                        .map((_, weekIndex) => (
                            <div
                                className={`${ROOT_CLASS_NAME}-month-row`}
                                key={`MonthRow-${weekIndex}`}
                            >
                                {DAYS.map((__, dayIndex) => {
                                    dayIndex += weekIndex * 7;
                                    const dayNumber = (dayIndex - spacesBeforeFirstDay) + 1; // prettier-ignore
                                    // a blank cell before the 1st or after the
                                    // last day holds the grid’s shape: there’s no
                                    // day in it to pick, so it isn’t a button
                                    if (dayNumber < 1 || dayNumber > totalDays) {
                                        return (
                                            <div
                                                className={`${ROOT_CLASS_NAME}-month-day-item is-empty`}
                                                key={`MonthDayItem-${dayNumber}`}
                                            />
                                        );
                                    }
                                    const date = getDateFromMonthAndDay(month, dayNumber);
                                    const isAfterDateRangeStart =
                                        dateRangeStartDay != null &&
                                        dayNumber > dateRangeStartDay;
                                    const isBeforeDateRangeEnd =
                                        (dateRangeEndDay == null &&
                                            dateRangeEndPreviewDay != null &&
                                            dayNumber < dateRangeEndPreviewDay) ||
                                        (dateRangeEndDay != null &&
                                            dayNumber < dateRangeEndDay);

                                    return (
                                        <button
                                            className={clsx(
                                                `${ROOT_CLASS_NAME}-month-day-item`,
                                                {
                                                    'end-date':
                                                        dayNumber === dateRangeEndDay,
                                                    'is-selected':
                                                        isAfterDateRangeStart &&
                                                        isBeforeDateRangeEnd,
                                                    'is-today':
                                                        today != null &&
                                                        month ===
                                                            getMonthFromDate(today) &&
                                                        dayNumber === today.getDate(),
                                                    'start-date':
                                                        dayNumber === dateRangeStartDay,
                                                },
                                            )}
                                            // the button shows only the day’s number,
                                            // which says nothing about the month to a
                                            // screen reader
                                            aria-label={formatDate(
                                                locale,
                                                'day',
                                                getDateFromMonthAndDay(
                                                    month,
                                                    dayNumber,
                                                    true,
                                                ),
                                            )}
                                            data-date={getDayKey(date)}
                                            key={`MonthDayItem-${dayNumber}`}
                                            onClick={handleClickDay}
                                            onMouseEnter={handleMouseEnterDay}
                                            type="button"
                                        >
                                            <span className="month-day-item-text">
                                                {formatDayNumber(locale, dayNumber)}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        ))}
                </div>
            </div>
        </Fragment>
    );
}
