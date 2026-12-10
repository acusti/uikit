// Every date string the calendar shows comes from Intl, through these helpers.
// They aren’t exported from the package: the components and the month-name
// utils take a locale and call them.

export const DEFAULT_LOCALE = 'en-US';

const resolvedLocales = new Map<string, string>();

/**
 * The locale to format in: the one given if Intl can use it, else en-US.
 *
 * 1. A malformed tag (`en_US`) makes Intl throw a RangeError.
 * 2. A tag Intl has no data for (`zz`) formats in the runtime’s own locale,
 *    which can differ between the server that prerenders a calendar and the
 *    browser that hydrates it.
 */
export const resolveLocale = (locale: string | undefined) => {
    if (locale == null) return DEFAULT_LOCALE;
    let resolved = resolvedLocales.get(locale);
    if (resolved == null) {
        try {
            resolved =
                Intl.DateTimeFormat.supportedLocalesOf(locale)[0] ?? DEFAULT_LOCALE;
        } catch {
            resolved = DEFAULT_LOCALE;
        }
        resolvedLocales.set(locale, resolved);
    }
    return resolved;
};

const FORMAT_OPTIONS = {
    day: { day: 'numeric', month: 'long', weekday: 'long', year: 'numeric' },
    month: { month: 'long' },
    monthShort: { month: 'short' },
    title: { month: 'long', year: 'numeric' },
    titleShort: { month: 'short', year: 'numeric' },
    // narrow, as short names overflow a day’s column in ar-EG and th-TH
    weekday: { weekday: 'narrow' },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

export type FormatName = keyof typeof FORMAT_OPTIONS;

const formats = new Map<string, Intl.DateTimeFormat>();

/**
 * Formats a date made by getUTCDate, as the named format in the locale.
 *
 * - **Calendar:** pinned to Gregorian, as the grid is laid out. Otherwise
 *   th-TH would count Buddhist-era years and fa-IR name Persian months.
 * - **Zone:** UTC, the zone getUTCDate makes the date in. A formatter made
 *   without one keeps the zone it was made in, which needn’t be the zone the
 *   calendar renders in (a test that stubs TZ, or a browser after the OS
 *   zone changes), and would then name the day before or after.
 * - **Era:** added to a format with a year when the year is before 1;
 *   without it, year -1 (2 BC) would read as the year 2.
 */
export const formatDate = (locale: string, name: FormatName, date: Date) => {
    const options: Intl.DateTimeFormatOptions = FORMAT_OPTIONS[name];
    const withEra = options.year != null && date.getUTCFullYear() < 1;
    const key = `${locale}|${name}|${withEra}`;
    let format = formats.get(key);
    if (format == null) {
        format = new Intl.DateTimeFormat(locale, {
            ...options,
            ...(withEra ? { era: 'short' } : null),
            calendar: 'gregory',
            timeZone: 'UTC',
        });
        formats.set(key, format);
    }
    return format.format(date);
};

/** a calendar day at midnight UTC, for formatDate */
export const getUTCDate = (year: number, monthIndex: number, day: number) => {
    const date = new Date(0);
    // setUTCFullYear, unlike Date.UTC, keeps years 0–99 as they are
    date.setUTCFullYear(year, monthIndex, day);
    return date;
};

const numberFormats = new Map<string, Intl.NumberFormat>();

/** a day of the month in the locale’s digits (١٢ in ar-EG) */
export const formatDayNumber = (locale: string, day: number) => {
    let format = numberFormats.get(locale);
    if (format == null) {
        format = new Intl.NumberFormat(locale, { useGrouping: false });
        numberFormats.set(locale, format);
    }
    return format.format(day);
};

type LocaleWithWeekInfo = {
    getWeekInfo?: () => { firstDay?: number };
    weekInfo?: { firstDay?: number };
};

/**
 * The day a week starts on in the locale, from 0 (Sunday) to 6 (Saturday),
 * as Date#getDay numbers them. Intl numbers them 1 (Monday) to 7 (Sunday).
 * Engines read it from getWeekInfo(), or from the weekInfo getter that came
 * before it; one that has neither starts the week on Sunday.
 */
export const getFirstDayOfWeek = (locale: string) => {
    const intlLocale = new Intl.Locale(locale) as LocaleWithWeekInfo;
    const weekInfo = intlLocale.getWeekInfo?.() ?? intlLocale.weekInfo;
    return (weekInfo?.firstDay ?? 7) % 7;
};
