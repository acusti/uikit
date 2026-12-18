// YYYY-MM-DD, YYYY-MM or YYYY, or the same with an expanded year
// (±YYYYYY), with no time
const DATE_ONLY_REGEX = /^([+-]\d{6}|\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;

/**
 * A date prop as a Date. A date-only string (“2024-01-15”, or “2024-01” or
 * “2024” for the 1st) is that day in the local time zone: Date reads it as
 * UTC midnight, which west of UTC is the evening before. A date-only string
 * for a day its month doesn’t have (“2024-02-31”) is an invalid date. Any
 * other string is read as Date reads it.
 */
export const parseDate = (date: Date | number | string) => {
    const parsed = new Date(date);
    if (typeof date !== 'string' || Number.isNaN(parsed.getTime())) return parsed;
    const match = DATE_ONLY_REGEX.exec(date);
    if (match == null) return parsed;
    const year = Number(match[1]);
    const month = Number(match[2] ?? 1);
    const day = Number(match[3] ?? 1);
    const localMidnight = getLocalDate(year, month - 1, day);
    // Date rolls a day past the month’s end over (2024-02-31 is March 2), so
    // a day that isn’t in its month isn’t a date
    if (localMidnight.getMonth() !== month - 1 || localMidnight.getDate() !== day) {
        return new Date(Number.NaN);
    }
    return localMidnight;
};

/**
 * The start of a day in local time: midnight, or 1:00 on a day whose clocks
 * skip midnight for daylight saving time. setFullYear, unlike the Date
 * constructor, keeps
 * years 0–99 as they are rather than reading them as 1900–1999. It keeps the
 * time of day, so midnight is set first: at the epoch’s local hour (23:00 in
 * the Azores), a day whose clocks skipped that hour would roll over into the
 * next one.
 */
export const getLocalDate = (year: number, monthIndex: number, day: number) => {
    const date = new Date(0);
    date.setHours(0, 0, 0, 0);
    date.setFullYear(year, monthIndex, day);
    return date;
};

/**
 * A date prop as the ISO time of the start of its day in local time (see
 * getLocalDate), the form onChange reports a clicked day in, or null if it
 * isn’t a valid date.
 */
export const toLocalMidnightISOString = (
    date: Date | null | number | string | undefined,
) => {
    if (date == null || date === '') return null;
    const parsed = parseDate(date);
    if (Number.isNaN(parsed.getTime())) return null;
    return getLocalDate(
        parsed.getFullYear(),
        parsed.getMonth(),
        parsed.getDate(),
    ).toISOString();
};
