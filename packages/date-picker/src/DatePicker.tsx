import clsx from 'clsx';
import { Fragment, useRef, useState } from 'react';

import { resolveLocale } from './intl.js';
import MonthCalendar from './MonthCalendar.js';
import styles from './styles/date-picker.css?inline';
import { getMonthFromDate } from './utils.js';
import { MONTH_FIRST, MONTH_LAST } from './YearInput.js';

export type Props = {
    className?: string;
    defaultDateEnd?: Date | null | number | string;
    defaultDateStart?: Date | null | number | string;
    /**
     * Boolean to specify whether the year in each month’s title can be
     * edited: clicked and typed, or stepped with ↑ and ↓. Defaults to true.
     */
    hasYearInput?: boolean;
    initialMonth?: number;
    isRange?: boolean;
    isTwoUp?: boolean;
    /**
     * The accessible names of the controls, for the copy Intl can’t
     * produce. Each defaults to its English name.
     */
    labels?: { nextMonth?: string; previousMonth?: string };
    /**
     * The BCP 47 tag of the locale to name months and days in, and to take
     * the first day of the week from. Defaults to en-US, not the runtime’s
     * locale, so a picker prerendered on a server hydrates with the same
     * text in the browser.
     */
    locale?: string;
    monthLimitFirst?: number;
    monthLimitLast?: number;
    onChange: (payload: { dateEnd?: null | string; dateStart: string }) => void;
    /**
     * Boolean to specify that date picker should initially render with the
     * end date’s month visible. The default behavior is to initially render
     * with the start date’s month visible.
     */
    showEndInitially?: boolean;
    useMonthAbbreviations?: boolean;
    /**
     * The day the week starts on, from 0 (Sunday) to 6 (Saturday); 7 is
     * Sunday too. Defaults to the locale’s first day of the week, which an
     * engine without Intl.Locale week info reads as Sunday: a prerendered
     * page should pass it so the server and browser agree.
     */
    weekStartsOn?: number;
};

const ROOT_CLASS_NAME = 'uktdatepicker';

const normalizeDate = (date: Date | null | number | string | undefined) => {
    if (date == null || date === '') return null;
    return typeof date === 'string' ? date : new Date(date).toISOString();
};

export default function DatePicker({
    className,
    defaultDateEnd,
    defaultDateStart,
    hasYearInput = true,
    initialMonth,
    isRange: _isRange,
    isTwoUp,
    labels,
    locale: _locale,
    monthLimitFirst,
    monthLimitLast: _monthLimitLast,
    onChange,
    showEndInitially,
    useMonthAbbreviations,
    weekStartsOn,
}: Props) {
    const locale = resolveLocale(_locale);
    const isRange = _isRange ?? defaultDateEnd != null;
    // In two-up view we see 1 more month, so monthLimitLast needs to be 1 less
    const monthLimitLast =
        isTwoUp && _monthLimitLast != null ? _monthLimitLast - 1 : _monthLimitLast;
    const defaultDateEndNormalized = normalizeDate(defaultDateEnd);
    const defaultDateStartNormalized = normalizeDate(defaultDateStart);
    const [dateEnd, setDateEnd] = useState(defaultDateEndNormalized);
    const [dateStart, setDateStart] = useState(defaultDateStartNormalized);
    const updatingDateEndRef = useRef(false);

    // lazy initializer: the initial month is only read on mount, and reading the
    // current date there (rather than during render) keeps render pure
    const [month, setMonth] = useState<number>(() => {
        let startMonth = initialMonth;
        if (startMonth == null) {
            // if no valid initial date, initially show present month as date end
            const useDateEnd = dateStart == null || Boolean(showEndInitially && dateEnd);
            // use date from props if set
            const initialDate = useDateEnd ? dateEnd : dateStart;
            startMonth = getMonthFromDate(
                initialDate == null ? new Date() : new Date(initialDate),
            );
            if (useDateEnd && isTwoUp) {
                startMonth -= 1;
            }
        }

        // clamp initial month to monthLimit bounds (monthLimitLast is already
        // the last month a two-up picker can start on)
        return Math.max(
            Math.min(startMonth, monthLimitLast ?? Number.MAX_SAFE_INTEGER),
            monthLimitFirst ?? Number.MIN_SAFE_INTEGER,
        );
    });
    const [dateEndPreview, setDateEndPreview] = useState<null | string>(null);

    const delta = isTwoUp ? 2 : 1;

    const handleClickLeftArrow = () => {
        setMonth((existingMonth: number) =>
            Math.max(existingMonth - delta, monthLimitFirst ?? -Infinity),
        );
    };

    const handleClickRightArrow = () => {
        setMonth((existingMonth: number) =>
            Math.min(existingMonth + delta, monthLimitLast ?? Infinity),
        );
    };

    const handleChange = (date: string) => {
        // If we last set the dateStart or we have a dateStart but no dateEnd, set dateEnd
        if (
            isRange &&
            dateStart != null &&
            (updatingDateEndRef.current || dateEnd == null)
        ) {
            // Ensure that dateEnd is after dateStart; if not, swap them
            if (date < dateStart) {
                setDateStart(date);
                setDateEnd(dateStart);
                onChange({ dateEnd: dateStart, dateStart: date });
            } else {
                setDateEnd(date);
                onChange({ dateEnd: date, dateStart });
            }
            updatingDateEndRef.current = false;
        } else {
            setDateStart(date);
            setDateEnd(null);
            if (isRange) {
                onChange({ dateEnd: null, dateStart: date });
                updatingDateEndRef.current = true;
            } else {
                onChange({ dateStart: date });
            }
        }
    };

    const handleChangeSecondMonth = (secondMonth: number) => {
        setMonth(secondMonth - 1);
    };

    const handleChangeEndPreview = (date: string) => {
        setDateEndPreview(date);
    };

    return (
        <Fragment>
            <style href="@acusti/date-picker/DatePicker" precedence="medium">
                {styles}
            </style>
            <div
                className={clsx(ROOT_CLASS_NAME, className, {
                    'two-up': isTwoUp,
                })}
            >
                <div className={`${ROOT_CLASS_NAME}-range-arrow-wrap`}>
                    <button
                        aria-label={labels?.previousMonth ?? 'Previous Month'}
                        className={clsx(`${ROOT_CLASS_NAME}-range-arrow left-arrow`, {
                            disabled: monthLimitFirst != null && month <= monthLimitFirst,
                        })}
                        onClick={handleClickLeftArrow}
                        type="button"
                    />
                    <button
                        aria-label={labels?.nextMonth ?? 'Next Month'}
                        className={clsx(`${ROOT_CLASS_NAME}-range-arrow right-arrow`, {
                            disabled: monthLimitLast != null && month >= monthLimitLast,
                        })}
                        onClick={handleClickRightArrow}
                        type="button"
                    />
                </div>
                <div className={`${ROOT_CLASS_NAME}-month-container`}>
                    <MonthCalendar
                        dateEnd={dateEnd}
                        dateEndPreview={dateEndPreview}
                        dateStart={dateStart}
                        isRange={isRange}
                        locale={locale}
                        month={month}
                        monthLimitFirst={monthLimitFirst}
                        // two-up, the second month has to fit after the first,
                        // limits or not
                        monthLimitLast={
                            monthLimitLast ?? (isTwoUp ? MONTH_LAST - 1 : undefined)
                        }
                        onChange={handleChange}
                        onChangeEndPreview={handleChangeEndPreview}
                        onChangeMonth={hasYearInput ? setMonth : undefined}
                        useMonthAbbreviations={useMonthAbbreviations}
                        weekStartsOn={weekStartsOn}
                    />
                    {isTwoUp ? (
                        <MonthCalendar
                            dateEnd={dateEnd}
                            dateEndPreview={dateEndPreview}
                            dateStart={dateStart}
                            isRange={isRange}
                            locale={locale}
                            month={month + 1}
                            // the second month’s limits are a month after the
                            // first’s, and its year moves the first month too
                            monthLimitFirst={(monthLimitFirst ?? MONTH_FIRST) + 1}
                            monthLimitLast={_monthLimitLast}
                            onChange={handleChange}
                            onChangeEndPreview={handleChangeEndPreview}
                            onChangeMonth={
                                hasYearInput ? handleChangeSecondMonth : undefined
                            }
                            useMonthAbbreviations={useMonthAbbreviations}
                            weekStartsOn={weekStartsOn}
                        />
                    ) : null}
                </div>
            </div>
        </Fragment>
    );
}
