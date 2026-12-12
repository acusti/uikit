// YYYY-MM-DD, or an expanded year (±YYYYYY-MM-DD), with no time
const DATE_ONLY_REGEX = /^([+-]\d{6}|\d{4})-(\d{2})-(\d{2})$/;

/**
 * A date prop as a Date. A date-only string (“2024-01-15”) is that day in
 * the local time zone: Date reads it as UTC midnight, which west of UTC is
 * the evening before. A date-only string for a day its month doesn’t have
 * (“2024-02-31”) is an invalid date. Any other string is read as Date reads it.
 */
export const parseDate = (date: Date | number | string) => {
    const parsed = new Date(date);
    if (typeof date !== 'string' || Number.isNaN(parsed.getTime())) return parsed;
    const match = DATE_ONLY_REGEX.exec(date);
    if (match == null) return parsed;
    const [year, month, day] = match.slice(1).map(Number);
    const localMidnight = getLocalMidnight(year, month - 1, day);
    // Date rolls a day past the month’s end over (2024-02-31 is March 2), so
    // a day that isn’t in its month isn’t a date
    if (localMidnight.getMonth() !== month - 1 || localMidnight.getDate() !== day) {
        return new Date(Number.NaN);
    }
    return localMidnight;
};

// setFullYear, unlike the Date constructor, keeps years 0–99 as they are;
// midnight is set first so that a day whose clocks skipped the epoch’s local
// hour can’t roll over into the next one
const getLocalMidnight = (year: number, monthIndex: number, day: number) => {
    const date = new Date(0);
    date.setHours(0, 0, 0, 0);
    date.setFullYear(year, monthIndex, day);
    return date;
};

/**
 * A date prop as the ISO time of its day’s local midnight, the form onChange
 * reports a clicked day in, or null if it isn’t a valid date.
 */
export const toLocalMidnightISOString = (
    date: Date | null | number | string | undefined,
) => {
    if (date == null || date === '') return null;
    const parsed = parseDate(date);
    if (Number.isNaN(parsed.getTime())) return null;
    return getLocalMidnight(
        parsed.getFullYear(),
        parsed.getMonth(),
        parsed.getDate(),
    ).toISOString();
};
