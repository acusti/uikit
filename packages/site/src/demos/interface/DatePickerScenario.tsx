// DatePicker’s scenario: booking a stay in a residency’s season. Month
// limits keep the calendar inside the season, and a bar under it draws the
// stay against the whole season, a block per month.
import { DatePicker, getMonthFromDate } from '@acusti/date-picker';
import { Style } from '@acusti/sheets';
import type { JsonValue } from '@acusti/uikit-stage';
import { useState } from 'react';

import type { ControlsSchema } from '../../playground/controls.js';
import datePickerEntry from '../../playground/entries/datePicker.js';
import EnumField from '../../playground/fields/EnumField.js';
import formatDate from '../../playground/formatDate.js';
import PropsPanel from '../../playground/PropsPanel.js';
import type { ControlValues } from '../../playground/registry.js';
import datePickerSheet from './date-picker.css?sheet';
import Scenario, { PanelSection, ScenarioCode } from './Scenario.js';

// next year’s season, fixed when the site is built, so the prerendered page
// and the browser’s agree and the demo never describes a season gone by
const YEAR = __BUILD_YEAR__ + 1;

const MONTH_NAMES = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
];

const MONTH_OPTIONS = MONTH_NAMES.map((name) => `${name} ${YEAR}`);

// a locale for each way a calendar can differ from en-US’s: a Monday start
// (fr-FR, de-DE), a year-first title (ja-JP), a non-Gregorian default
// calendar (th-TH), and right-to-left scripts (ar-EG, also with its own
// digits and a Saturday start; he-IL)
const LOCALES = {
    'ar-EG': 'rtl',
    'de-DE': 'ltr',
    'en-US': 'ltr',
    'fr-FR': 'ltr',
    'he-IL': 'rtl',
    'ja-JP': 'ltr',
    'th-TH': 'ltr',
} as const;
type Locale = keyof typeof LOCALES;

const isLocale = (value: JsonValue | undefined): value is Locale =>
    typeof value === 'string' && Object.hasOwn(LOCALES, value);

const datePickerControls = datePickerEntry.controls;
const controls: ControlsSchema = {
    // the Playground’s controls for these, on by default here
    isRange: {
        default: true,
        description: 'Off: book a single day, for a visit.',
        kind: 'boolean',
        label: datePickerControls.isRange.label,
    },
    isTwoUp: {
        default: true,
        description: 'A season of one month shows just that month.',
        kind: 'boolean',
        label: datePickerControls.isTwoUp.label,
    },
    locale: {
        default: 'en-US',
        description: 'ar-EG and he-IL lay the calendar out right to left.',
        kind: 'enum',
        label: 'Locale',
        options: Object.keys(LOCALES),
    },
    monthLimitFirst: {
        default: MONTH_OPTIONS[4],
        kind: 'enum',
        label: 'Season opens',
        options: MONTH_OPTIONS,
    },
    monthLimitLast: {
        default: MONTH_OPTIONS[8],
        kind: 'enum',
        label: 'Season closes',
        options: MONTH_OPTIONS,
    },
};

const FIELDS = { enum: EnumField };

type Stay = { dateEnd: null | string; dateStart: null | string };

// local midday, with no offset: the same calendar day wherever it is read,
// on the server that prerenders the page and in the browser
const START_STAY: Stay = {
    dateEnd: `${YEAR}-06-17T12:00:00`,
    dateStart: `${YEAR}-06-10T12:00:00`,
};

/** the 0-based month in YEAR an enum value names */
function getMonthIndex(value: JsonValue | undefined, fallback: number) {
    const index = typeof value === 'string' ? MONTH_OPTIONS.indexOf(value) : -1;
    return index === -1 ? fallback : index;
}

/** a date’s calendar day as days since 1 January YEAR, read where it is */
function getDayOfYear(value: string) {
    const date = new Date(value);
    return Math.round(
        (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) -
            Date.UTC(YEAR, 0, 1)) /
            86_400_000,
    );
}

const getDaysInMonth = (month: number) => new Date(YEAR, month + 1, 0).getDate();
const getFirstDayOfMonth = (month: number) =>
    Math.round((Date.UTC(YEAR, month, 1) - Date.UTC(YEAR, 0, 1)) / 86_400_000);

export default function DatePickerScenario() {
    const [values, setValues] = useState<ControlValues>({});
    const [stay, setStay] = useState<Stay>(START_STAY);
    const [notice, setNotice] = useState<null | string>(null);

    const isRange = values.isRange !== false;
    const locale = isLocale(values.locale) ? values.locale : 'en-US';
    const firstMonth = getMonthIndex(values.monthLimitFirst, 4);
    const lastMonth = getMonthIndex(values.monthLimitLast, 8);
    // two months would show one outside a season of one
    const isTwoUp = values.isTwoUp !== false && lastMonth > firstMonth;
    const season = getSeason(firstMonth, lastMonth);
    const seasonLength = season.end - season.start + 1;

    const handleChange = (name: string, value: JsonValue | undefined) => {
        const next = { ...values, [name]: value };
        // a season that closes before it opens: the other limit follows
        const first = getMonthIndex(next.monthLimitFirst, 4);
        const last = getMonthIndex(next.monthLimitLast, 8);
        if (first > last) {
            if (name === 'monthLimitFirst') next.monthLimitLast = value;
            else next.monthLimitFirst = value;
        }
        setValues(next);
        // a stay outside the new season can’t be booked: clear it
        const nextSeason = getSeason(
            getMonthIndex(next.monthLimitFirst, 4),
            getMonthIndex(next.monthLimitLast, 8),
        );
        const isOutside = [stay.dateStart, stay.dateEnd].some(
            (date) =>
                date != null &&
                (getDayOfYear(date) < nextSeason.start ||
                    getDayOfYear(date) > nextSeason.end),
        );
        if (isOutside) {
            setStay({ dateEnd: null, dateStart: null });
            setNotice('The stay was outside the new season, so it was cleared.');
        } else if (name === 'isRange' && value === false && stay.dateEnd != null) {
            setStay({ dateEnd: null, dateStart: stay.dateStart });
            setNotice(null);
        } else {
            setNotice(null);
        }
    };

    const monthLimitFirst = getMonthFromDate(new Date(YEAR, firstMonth));
    const monthLimitLast = getMonthFromDate(new Date(YEAR, lastMonth));
    const start = stay.dateStart == null ? null : getDayOfYear(stay.dateStart);
    const end = stay.dateEnd == null || !isRange ? start : getDayOfYear(stay.dateEnd);
    const nights = start != null && end != null ? end - start : 0;

    let summary: string;
    if (stay.dateStart == null) {
        summary = isRange ? 'Pick a check-in day.' : 'Pick a day.';
    } else if (!isRange) {
        summary = `A visit on ${formatDate(stay.dateStart)}.`;
    } else if (stay.dateEnd == null) {
        summary = `Check in ${formatDate(stay.dateStart)}. Now pick a check-out day.`;
    } else {
        summary = `${formatDate(stay.dateStart)} to ${formatDate(stay.dateEnd)}: ${nights} ${nights === 1 ? 'night' : 'nights'}.`;
    }

    // the props as the scenario passes them, the stay as its defaults
    const printCode = () => {
        const picker = [
            '<DatePicker',
            ...(isRange && stay.dateEnd != null
                ? ['    defaultDateEnd={stay.dateEnd}']
                : []),
            ...(stay.dateStart == null ? [] : ['    defaultDateStart={stay.dateStart}']),
            ...(stay.dateStart == null
                ? [
                      `    initialMonth={getMonthFromDate(new Date(${YEAR}, ${firstMonth}))}`,
                  ]
                : []),
            ...(isRange ? ['    isRange'] : []),
            ...(isTwoUp ? ['    isTwoUp'] : []),
            ...(locale === 'en-US' ? [] : [`    locale="${locale}"`]),
            `    monthLimitFirst={getMonthFromDate(new Date(${YEAR}, ${firstMonth}))}`,
            `    monthLimitLast={getMonthFromDate(new Date(${YEAR}, ${lastMonth}))}`,
            '    onChange={setStay}',
            '/>',
        ];
        // a right-to-left locale needs dir="rtl" on an element around the picker
        const code =
            LOCALES[locale] === 'rtl'
                ? ['<div dir="rtl">', ...picker.map((line) => `    ${line}`), '</div>']
                : picker;
        return [
            "import { DatePicker, getMonthFromDate } from '@acusti/date-picker';",
            '',
            ...code,
        ].join('\n');
    };

    const months = Array.from(
        { length: lastMonth - firstMonth + 1 },
        (_, index) => firstMonth + index,
    );

    return (
        <Scenario
            id="date-picker-scenario"
            lede={`A residency’s ${YEAR} season is open for booking. Pick a check-in day, then a check-out day: the calendar keeps to the season’s months, and the bar draws the stay against the whole season.`}
            panel={
                <>
                    <Style sheet={datePickerSheet} />
                    <PanelSection title="Props">
                        <PropsPanel
                            controls={controls}
                            fields={FIELDS}
                            onChange={handleChange}
                            values={values}
                        />
                    </PanelSection>
                    <PanelSection title="Month limits">
                        <p className="scenario-note">
                            A month is a count of months since January 1970:{' '}
                            <code>getMonthFromDate</code> makes one from a date. With no
                            date picked, <code>initialMonth</code> opens the calendar on
                            the season’s first month rather than today’s, so the page
                            prerenders the same calendar it hydrates.
                        </p>
                    </PanelSection>
                    <PanelSection title="Locale">
                        <p className="scenario-note">
                            <code>locale</code> defaults to en-US rather than the
                            browser’s, so the server and the browser render the same text:
                            an app passes its own. The names, digits and first day of the
                            week come from <code>Intl</code>; the arrows’ names come from{' '}
                            <code>labels</code>, and a right-to-left locale needs{' '}
                            <code>dir="rtl"</code> on an ancestor.
                        </p>
                    </PanelSection>
                </>
            }
            title="Book a stay"
        >
            <div className="date-picker-scenario-calendar" dir={LOCALES[locale]}>
                <DatePicker
                    defaultDateEnd={isRange ? stay.dateEnd : null}
                    defaultDateStart={stay.dateStart}
                    initialMonth={stay.dateStart == null ? monthLimitFirst : undefined}
                    isRange={isRange}
                    isTwoUp={isTwoUp}
                    // a new picker for new limits, opening on the stay’s month
                    key={`${firstMonth}-${lastMonth}-${isRange}-${isTwoUp}`}
                    locale={locale}
                    monthLimitFirst={monthLimitFirst}
                    monthLimitLast={monthLimitLast}
                    onChange={({ dateEnd, dateStart }) => {
                        setNotice(null);
                        setStay({ dateEnd: dateEnd ?? null, dateStart });
                    }}
                />
            </div>
            <div className="date-picker-scenario-season">
                <div aria-hidden className="date-picker-scenario-bar">
                    {months.map((month) => (
                        <span
                            className="date-picker-scenario-month"
                            key={month}
                            style={{ flexGrow: getDaysInMonth(month) }}
                        >
                            {MONTH_NAMES[month].slice(0, 3)}
                        </span>
                    ))}
                    {start == null || end == null ? null : (
                        <span
                            className={[
                                'date-picker-scenario-stay',
                                stay.dateEnd == null && isRange ? 'is-open-ended' : '',
                            ]
                                .filter(Boolean)
                                .join(' ')}
                            style={{
                                left: `${((start - season.start) / seasonLength) * 100}%`,
                                width: `${((end - start + 1) / seasonLength) * 100}%`,
                            }}
                        />
                    )}
                </div>
                <p aria-live="polite" className="date-picker-scenario-summary">
                    {summary}
                    {notice == null ? null : <> {notice}</>}
                </p>
            </div>
            <ScenarioCode label="Code">{printCode()}</ScenarioCode>
        </Scenario>
    );
}

/** a season’s first and last days, from its first and last months */
function getSeason(firstMonth: number, lastMonth: number) {
    return {
        end: getFirstDayOfMonth(lastMonth) + getDaysInMonth(lastMonth) - 1,
        start: getFirstDayOfMonth(firstMonth),
    };
}
