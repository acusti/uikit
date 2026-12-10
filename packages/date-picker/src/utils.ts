import { DEFAULT_LOCALE, formatDate, getUTCDate, resolveLocale } from './intl.js';

// The following utils work on a “month” as a unique numerical value
// representing the number of months since the unix epoch (jan 1970)
const START_YEAR = 1970;

const getYearFromDate = (date: Date, asUTC?: boolean) =>
    (asUTC ? date.getUTCFullYear() : date.getFullYear()) - START_YEAR;

export const getMonthFromDate = (date: Date, asUTC?: boolean) => {
    const yearAsMonths = getYearFromDate(date, asUTC) * 12;
    return yearAsMonths + (asUTC ? date.getUTCMonth() : date.getMonth());
};

export const getYearFromMonth = (month: number) => Math.floor(month / 12) + START_YEAR;

// the 1st of the same month of the year in 2000 (any year names it the same),
// to format the month’s name from, or null if month isn’t finite
const getMonthOfYearDate = (month: number) => {
    if (Number.isFinite(month)) {
        const index = month % 12;
        return getUTCDate(2000, index < 0 ? 12 + index : index, 1);
    }
    return null;
};

/** the month’s name in the locale, without its year (“February”) */
export const getMonthNameFromMonth = (month: number, locale = DEFAULT_LOCALE): string => {
    const date = getMonthOfYearDate(month);
    return date == null ? '' : formatDate(resolveLocale(locale), 'month', date);
};

/** the month’s abbreviated name in the locale, without its year (“Feb”) */
export const getMonthAbbreviationFromMonth = (month: number, locale = DEFAULT_LOCALE) => {
    const date = getMonthOfYearDate(month);
    return date == null ? '' : formatDate(resolveLocale(locale), 'monthShort', date);
};

export const getDateFromMonthAndDay = (month: number, day: number, asUTC?: boolean) => {
    const monthIn12 = month < 0 ? (12 - Math.abs(month % 12)) % 12 : month % 12;
    const year = getYearFromMonth(month);
    // setFullYear, unlike the Date constructor and Date.UTC, keeps years
    // 0–99 as they are rather than reading them as 1900–1999
    const date = new Date(0);
    if (asUTC) {
        date.setUTCFullYear(year, monthIn12, day);
    } else {
        // setFullYear keeps the time of day, so set midnight first: at the
        // epoch’s local hour (23:00 in the Azores), a day whose clocks skipped
        // that hour would roll over into the next one
        date.setHours(0, 0, 0, 0);
        date.setFullYear(year, monthIn12, day);
    }
    return date;
};

export const getLastDateFromMonth = (month: number, asUTC?: boolean) => {
    // day 0 of the next month is the last day of the current month
    return getDateFromMonthAndDay(month + 1, 0, asUTC);
};
