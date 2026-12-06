import clsx from 'clsx';
import { Fragment, useSyncExternalStore } from 'react';

import styles from './styles/month-calendar.css?inline';
import {
    getDateFromMonthAndDay,
    getLastDateFromMonth,
    getMonthFromDate,
    getMonthNameFromMonth,
    getYearFromMonth,
} from './utils.js';

export type Props = {
    className?: string;
    dateEnd?: Date | null | number | string;
    dateEndPreview?: null | string;
    dateStart?: Date | null | number | string;
    isRange?: boolean;
    month: number; // a unique numerical value representing the number of months since jan 1970
    onChange?: (date: string) => void;
    onChangeEndPreview?: (date: string) => void;
    title?: string;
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
    month: _month,
    onChange,
    onChangeEndPreview,
    title,
}: Props) {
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
    const year = getYearFromMonth(month);
    title = title ?? `${getMonthNameFromMonth(month)} ${year}`;
    const firstDate = getDateFromMonthAndDay(month, 1);
    const lastDate = getLastDateFromMonth(month);
    const totalDays = lastDate.getDate();
    const firstDay = firstDate.getDay();
    const spacesAfterLastDay = 7 - (lastDate.getDay() % 7); // prettier-ignore
    const daySpaces = totalDays + firstDay + spacesAfterLastDay;

    const [dateRangeStartDay, dateRangeEndDay, dateRangeEndPreviewDay]: DateRangeDays = [
        dateStart,
        dateEnd,
        dateEndPreview,
    ].reduce(
        (acc: DateRangeDays, date, index) => {
            if (date != null && !(date instanceof Date)) {
                date = new Date(date);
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
            <div className={clsx(ROOT_CLASS_NAME, className, { 'is-range': isRange })}>
                <div className={`${ROOT_CLASS_NAME}-month-title`}>
                    <h3 className={`${ROOT_CLASS_NAME}-month-title-text`}>{title}</h3>
                </div>
                <div className={`${ROOT_CLASS_NAME}-month-week`}>
                    <div className="week-day-item">
                        <span className="week-day-item-text">Su</span>
                    </div>
                    <div className="week-day-item">
                        <span className="week-day-item-text">Mo</span>
                    </div>
                    <div className="week-day-item">
                        <span className="week-day-item-text">Tu</span>
                    </div>
                    <div className="week-day-item">
                        <span className="week-day-item-text">We</span>
                    </div>
                    <div className="week-day-item">
                        <span className="week-day-item-text">Th</span>
                    </div>
                    <div className="week-day-item">
                        <span className="week-day-item-text">Fr</span>
                    </div>
                    <div className="week-day-item">
                        <span className="week-day-item-text">Sa</span>
                    </div>
                </div>
                <div className={`${ROOT_CLASS_NAME}-month-days`}>
                    {Array(Math.floor(daySpaces / 7))
                        .fill(null)
                        .map((_, weekIndex) => (
                            <div
                                className={`${ROOT_CLASS_NAME}-month-row`}
                                key={`MonthRow-${weekIndex}`}
                            >
                                {DAYS.map((__, dayIndex) => {
                                    dayIndex += weekIndex * 7;
                                    const dayNumber = (dayIndex - firstDay) + 1; // prettier-ignore
                                    const isEmpty =
                                        dayNumber < 1 || dayNumber > totalDays;
                                    const date = isEmpty
                                        ? null
                                        : getDateFromMonthAndDay(month, dayNumber);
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
                                                        !isEmpty &&
                                                        dayNumber === dateRangeEndDay,
                                                    'is-empty': isEmpty,
                                                    'is-selected':
                                                        !isEmpty &&
                                                        isAfterDateRangeStart &&
                                                        isBeforeDateRangeEnd,
                                                    'is-today':
                                                        !isEmpty &&
                                                        today != null &&
                                                        month ===
                                                            getMonthFromDate(today) &&
                                                        dayNumber === today.getDate(),
                                                    'start-date':
                                                        !isEmpty &&
                                                        dayNumber === dateRangeStartDay,
                                                },
                                            )}
                                            data-date={
                                                date == null ? undefined : getDayKey(date)
                                            }
                                            disabled={isEmpty}
                                            key={`MonthDayItem-${dayNumber}`}
                                            onClick={handleClickDay}
                                            onMouseEnter={handleMouseEnterDay}
                                            type="button"
                                        >
                                            {isEmpty ? null : (
                                                <span className="month-day-item-text">
                                                    {dayNumber}
                                                </span>
                                            )}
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
