import { flushSync } from 'react-dom';
import {
    type ChangeEvent,
    type CSSProperties,
    type KeyboardEvent,
    useRef,
    useState,
} from 'react';

import {
    formatDate,
    formatYearNumber,
    getUTCDate,
    getYearFieldName,
    normalizeDigits,
} from './intl.js';
import { getYearFromMonth } from './utils.js';

export type Props = {
    /** the id of an element that describes the year button, outside the heading */
    descriptionId: string;
    /** the year as the title shows it, with its era if it has one */
    label: string;
    /** a locale resolveLocale returned */
    locale: string;
    month: number;
    /** the first month the calendar can show, if it’s limited */
    monthLimitFirst?: number;
    /** the last month the calendar can show, if it’s limited */
    monthLimitLast?: number;
    onChangeMonth: (month: number) => void;
};

const START_YEAR = 1970;

// Date holds ±8.64e15 ms around 1970: whole years from -271820 to 275759
export const MONTH_FIRST = (-271_820 - START_YEAR) * 12;
export const MONTH_LAST = (275_759 - START_YEAR) * 12 + 11;
const YEAR_FIRST = getYearFromMonth(MONTH_FIRST);
const YEAR_LAST = getYearFromMonth(MONTH_LAST);

const clamp = (value: number, min: number, max: number) =>
    Math.max(min, Math.min(max, value));

/**
 * A year as typed: a whole number, signed or not, in the locale’s digits,
 * ASCII or full-width ones, or null. Years before 1 count down from 0 (1
 * BC), as the field shows them.
 */
function parseYear(locale: string, value: string) {
    const text = normalizeDigits(locale, value).trim();
    return /^[+-]?\d+$/.test(text) ? Number(text) : null;
}

// a year as the locale writes it, unless Date can’t hold it
function getYearText(locale: string, year: number) {
    const date = getUTCDate(year, 0, 1);
    return Number.isNaN(date.getTime()) ? undefined : formatDate(locale, 'year', date);
}

/**
 * The year in a month’s title, as a button that looks like the text it
 * replaces. Clicking it turns it into a field: type a year and press Enter
 * or leave the field to go to it, or step through the years with ↑ and ↓.
 */
export default function YearInput({
    descriptionId,
    label,
    locale,
    month,
    monthLimitFirst = MONTH_FIRST,
    monthLimitLast = MONTH_LAST,
    onChangeMonth,
}: Props) {
    const year = getYearFromMonth(month);
    const yearFirst = getYearFromMonth(monthLimitFirst);
    const yearLast = getYearFromMonth(monthLimitLast);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    // what Escape goes back to, and how wide the year was
    const [editing, setEditing] = useState<null | { month: number; width: number }>(null);
    // Set once Enter or Escape has ended the edit, so that a blur after it
    // commits nothing. Removing the focused field fires a blur in Chromium,
    // which React doesn’t dispatch while flushSync commits; this is a hedge
    // for a React or browser that does, where it would undo Escape’s revert.
    const isDoneRef = useRef(false);
    // what’s typed since the field opened or last stepped, until it’s committed
    const [draft, setDraft] = useState<null | string>(null);

    // go to a year, keeping the month, within the limits: the year first,
    // so a year past the last is the last, then the month within that year
    const goToYear = (nextYear: number) => {
        const yearInLimits = clamp(nextYear, yearFirst, yearLast);
        const nextMonth = clamp(
            month + (yearInLimits - year) * 12,
            monthLimitFirst,
            monthLimitLast,
        );
        if (nextMonth !== month) onChangeMonth(nextMonth);
        return yearInLimits;
    };

    const startEditing = () => {
        isDoneRef.current = false;
        setDraft(null);
        // the year’s own width (the button is content-box) in CSS pixels,
        // which getBoundingClientRect isn’t inside a scaled ancestor, such as
        // a popover that scales in
        const button = buttonRef.current;
        const width =
            button == null ? 0 : parseFloat(getComputedStyle(button).width) || 0;
        // flushSync renders the field before focusing it, within the tap,
        // which is what lets iOS open its keyboard
        flushSync(() => setEditing({ month, width }));
        inputRef.current?.focus();
        inputRef.current?.select();
    };

    const stopEditing = ({ returnFocus }: { returnFocus: boolean }) => {
        isDoneRef.current = true;
        flushSync(() => setEditing(null));
        if (returnFocus) buttonRef.current?.focus();
    };

    const commit = (value: string) => {
        const nextYear = parseYear(locale, value);
        if (nextYear != null) goToYear(nextYear);
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        // a key that an IME is taking is the IME’s
        // eslint-disable-next-line typescript/no-deprecated
        if (event.nativeEvent.isComposing || event.keyCode === 229) return;
        const input = event.currentTarget;

        if (event.key === 'Enter' || event.key === 'Escape') {
            // Enter would submit a form the picker is in, and Escape would
            // close a dialog or popover it’s in
            event.preventDefault();
            event.stopPropagation();
            if (event.key === 'Enter') {
                commit(input.value);
            } else if (editing != null && editing.month !== month) {
                onChangeMonth(editing.month);
            }
            stopEditing({ returnFocus: true });
            return;
        }

        if (event.altKey || event.ctrlKey || event.metaKey) return;
        let step = 0;
        if (event.key === 'ArrowUp') step = event.shiftKey ? 10 : 1;
        else if (event.key === 'ArrowDown') step = event.shiftKey ? -10 : -1;
        else if (event.key === 'PageUp') step = 10;
        else if (event.key === 'PageDown') step = -10;
        if (step === 0) return;

        event.preventDefault();
        // step on from what’s typed, if it’s a year
        const nextYear = goToYear((parseYear(locale, input.value) ?? year) + step);
        input.value = formatYearNumber(locale, nextYear);
        input.select();
        setDraft(null);
    };

    const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
        setDraft(event.currentTarget.value);
    };

    const handleBlur = () => {
        if (isDoneRef.current) return;
        commit(inputRef.current?.value ?? '');
        stopEditing({ returnFocus: false });
    };

    // the field’s value, for a screen reader: the year typed, if it is one
    const fieldYear = draft == null ? year : parseYear(locale, draft);

    return editing == null ? (
        <button
            aria-describedby={descriptionId}
            className="uktmonthcalendar-month-title-year"
            onClick={startEditing}
            ref={buttonRef}
            type="button"
        >
            {label}
        </button>
    ) : (
        <input
            aria-label={getYearFieldName(locale)}
            // by year, so the month DatePicker keeps two-up for the other
            // calendar at either end of Date’s range doesn’t read as a limit
            aria-valuemax={yearLast === YEAR_LAST ? undefined : yearLast}
            aria-valuemin={yearFirst === YEAR_FIRST ? undefined : yearFirst}
            aria-valuenow={fieldYear ?? undefined}
            // “1985年” in ja-JP, and “1 BC” for the year 0, which the field shows as 0
            aria-valuetext={
                fieldYear == null ? undefined : getYearText(locale, fieldYear)
            }
            autoComplete="off"
            className="uktmonthcalendar-month-title-year-input"
            defaultValue={formatYearNumber(locale, year)}
            enterKeyHint="done"
            inputMode="numeric"
            onBlur={handleBlur}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            ref={inputRef}
            role="spinbutton"
            spellCheck={false}
            // as wide as the year was, and wider if what’s typed needs it
            style={
                { '--uktmonthcalendar-year-width': `${editing.width}px` } as CSSProperties
            }
            type="text"
        />
    );
}
