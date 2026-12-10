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
    weekday: { weekday: 'short' },
    weekdayNarrow: { weekday: 'narrow' },
    year: { year: 'numeric' },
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
const getDateFormat = (locale: string, name: FormatName, date: Date) => {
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
    return format;
};

export const formatDate = (locale: string, name: FormatName, date: Date) =>
    getDateFormat(locale, name, date).format(date);

/** formatDate’s text in its parts: a title’s month, year, era and the literals between */
export const formatDateToParts = (locale: string, name: FormatName, date: Date) =>
    getDateFormat(locale, name, date).formatToParts(date);

/** a calendar day at midnight UTC, for formatDate */
export const getUTCDate = (year: number, monthIndex: number, day: number) => {
    const date = new Date(0);
    // setUTCFullYear, unlike Date.UTC, keeps years 0–99 as they are
    date.setUTCFullYear(year, monthIndex, day);
    return date;
};

// the narrow names CLDR’s root locale gives, Sunday to Saturday: Intl falls
// back to them, English initials, where a locale has no narrow names of its own
const ROOT_NARROW_WEEKDAYS = 'SMTWTFS';

/**
 * Where a locale’s short weekday names (“الأربعاء”, “domingo”) fill or
 * overflow a day’s 46px column, its headings use narrow names; everywhere
 * else they use short ones, which tell apart the days narrow ones repeat
 * (S M T W T F S).
 *
 * 1. **What is listed:** a language, `language-Script` or `language-REGION`
 *    whose widest short name is 38.9px or more at the headings’ 13px, in
 *    serif or sans-serif. The most specific key a locale maximizes to wins,
 *    so SHORT_WEEKDAY_LOCALES lists the variants that fit where their
 *    language doesn’t.
 * 2. **Root fallback:** some listed locales (sw, bho, pa-Arab and others)
 *    have no narrow names in CLDR, and Intl gives them English initials,
 *    so getWeekdayFormatName keeps their short names. They stay listed so
 *    that narrow names CLDR adds for them later are used without a change.
 * 3. **What was measured:** each of the 246 languages Node’s ICU has data
 *    for (CLDR 48), and each region or script of one whose short names
 *    differ from the language’s, formatted in Node and measured in Chromium
 *    on Linux, each in a page of its own with `lang` set: Chromium caches
 *    fallback fonts per page, and a font picked for one script can widen
 *    the next. Measure again when CLDR changes; another platform’s fonts
 *    may differ by a few pixels near the cutoff (ky at 38.97px, chr at
 *    38.6px).
 */
const NARROW_WEEKDAY_LOCALES = new Set([
    'ar',
    'ars',
    'bem',
    'bgc',
    'bho',
    'bo',
    'bua',
    'ccp',
    'ckb',
    'csw',
    'fa',
    'gaa',
    'hi-Latn',
    'jgo',
    'kab',
    'kkj',
    'km',
    'ks-Deva',
    'kxv',
    'ky',
    'lij',
    'lkt',
    'lmo',
    'lo',
    'lv',
    'mgo',
    'ml',
    'mni',
    'my',
    'nds',
    'nnh',
    'nus',
    'oc',
    'or',
    'pa-Arab',
    'pms',
    'prg',
    'pt-AO',
    'pt-CH',
    'pt-CV',
    'pt-GQ',
    'pt-GW',
    'pt-LU',
    'pt-MO',
    'pt-MZ',
    'pt-PT',
    'pt-ST',
    'pt-TL',
    'sw',
    'szl',
    'te',
    'th',
    'tok',
    'vai',
    'vmw',
    'yi',
    'yo',
    'yue',
    'za',
]);

const SHORT_WEEKDAY_LOCALES = new Set(['kxv-Deva', 'kxv-Orya', 'vai-Latn']);

const weekdayFormatNames = new Map<string, FormatName>();

const hasRootNarrowWeekdays = (locale: string) => {
    let names = '';
    for (let day = 1; day <= 7; day++) {
        names += formatDate(locale, 'weekdayNarrow', getUTCDate(2023, 0, day));
    }
    return names === ROOT_NARROW_WEEKDAYS;
};

/** the name of the weekday format whose names fit a day’s column in the locale */
export const getWeekdayFormatName = (locale: string) => {
    let name = weekdayFormatNames.get(locale);
    if (name == null) {
        const { language, region, script } = new Intl.Locale(locale).maximize();
        const key = [`${language}-${region}`, `${language}-${script}`, language].find(
            (candidate) =>
                NARROW_WEEKDAY_LOCALES.has(candidate) ||
                SHORT_WEEKDAY_LOCALES.has(candidate),
        );
        name =
            key == null || SHORT_WEEKDAY_LOCALES.has(key) || hasRootNarrowWeekdays(locale)
                ? 'weekday'
                : 'weekdayNarrow';
        weekdayFormatNames.set(locale, name);
    }
    return name;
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

/** a year as its field shows it: a signed whole number in the locale’s digits */
export const formatYearNumber = formatDayNumber;

const digitMaps = new Map<string, Map<string, string>>();

/**
 * A number as typed, in the locale’s digits (١٩٨٥ in ar-EG), ASCII ones or
 * full-width ones (what a Japanese IME types), with ASCII digits and an
 * ASCII minus. The bidi marks a locale puts around a sign are dropped.
 */
export const normalizeDigits = (locale: string, text: string) => {
    let digits = digitMaps.get(locale);
    if (digits == null) {
        digits = new Map();
        for (let digit = 0; digit < 10; digit++) {
            digits.set(formatDayNumber(locale, digit), String(digit));
        }
        digitMaps.set(locale, digits);
    }
    return Array.from(text.normalize('NFKC'), (char) => digits.get(char) ?? char)
        .join('')
        .replace(/[\u061C\u200E\u200F]/g, '')
        .replace(/\u2212/g, '-');
};

const yearFieldNames = new Map<string, string>();

/** what the locale calls a year field (“year”, “année”), for its accessible name */
export const getYearFieldName = (locale: string) => {
    let name = yearFieldNames.get(locale);
    if (name == null) {
        try {
            name =
                new Intl.DisplayNames(locale, { type: 'dateTimeField' }).of('year') ??
                'year';
        } catch {
            // an engine with no Intl.DisplayNames, or none for date fields
            name = 'year';
        }
        yearFieldNames.set(locale, name);
    }
    return name;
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
