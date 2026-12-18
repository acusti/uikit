// The controls schema: what kind of value each editable prop takes, its
// default and its limits. One schema drives three things: the props panel
// (which kit component edits the prop), the code view (a prop equal to its
// default is left out) and the checks on values. Every value is checked
// for what its component can take before it renders (getShapeError), and a
// share link’s values are also held to their control’s format and limits
// as the link loads (getValueError).
import type { JsonValue } from '@acusti/uikit-stage';

export type BooleanControl = ControlBase & { default?: boolean; kind: 'boolean' };

/** an entry in an `items` control: what a list item shows, and the value it submits */
export type ItemValue = { label: string; value: string };

/** an annotation specific to the current instance, distinct from generic prop docs */
export type ControlNote = {
    /** optional subject label shown before the note (e.g. a filename) */
    subject?: string;
    text: string;
    /** 'muted' marks a caveat such as a prop having no effect or cropping */
    tone?: 'active' | 'muted';
};

type ControlBase = {
    /** a sentence on what the prop does, shown under its control */
    description?: string;
    /** the props panel’s label for the control */
    label: string;
    /** an annotation specific to the current instance, shown as a callout */
    note?: ControlNote;
    /** sorts before KIND_ORDER (defaults to 0); higher numbers move controls later */
    order?: number;
    /**
     * The component reads the prop only when it mounts (e.g. a `default…`
     * prop), so the Playground remounts the instance when the panel changes it
     */
    remount?: boolean;
};

/** a colour as a hex code or a CSS colour function with plain numeric arguments */
export type ColorControl = ControlBase & {
    /** also accept SVG’s `none` paint keyword (for fill and stroke props) */
    allowNone?: boolean;
    default?: string;
    kind: 'color';
};

export type Control =
    | BooleanControl
    | ColorControl
    | CSSLengthControl
    | DateControl
    | EnumControl
    | ItemsControl
    | NumberControl
    | StringControl;

export type ControlKind = Control['kind'];

export type ControlsSchema = Readonly<Record<string, Control>>;

/** a CSS length: a number with a length unit (or a bare 0) */
export type CSSLengthControl = ControlBase & {
    default?: string;
    kind: 'css-length';
    /** the largest number the length can have, in any unit */
    max?: number;
    /** the smallest number the length can have, in any unit */
    min?: number;
};

/** a date as an ISO 8601 string (a date, or a date and time) */
export type DateControl = ControlBase & { default?: string; kind: 'date' };

export type EnumControl = ControlBase & {
    default?: string;
    kind: 'enum';
    options: ReadonlyArray<string>;
};

/** a list of { label, value } items, e.g. a dropdown’s options */
export type ItemsControl = ControlBase & {
    default?: ReadonlyArray<ItemValue>;
    kind: 'items';
    maxItems?: number;
};

export type NumberControl = ControlBase & {
    default?: number;
    /** only whole numbers */
    integer?: boolean;
    kind: 'number';
    max?: number;
    min?: number;
    step?: number;
};

export type StringControl = ControlBase & {
    default?: string;
    kind: 'string';
    maxLength?: number;
};

/** the longest string any control accepts, when it doesn’t set its own maxLength */
export const MAX_STRING_LENGTH = 500;

/** the most items an items control accepts, when it doesn’t set its own maxItems */
export const MAX_ITEMS = 50;

const LENGTH_UNITS = [
    'ch',
    'cm',
    'dvh',
    'dvw',
    'em',
    'ex',
    'in',
    'lh',
    'mm',
    'pc',
    'pt',
    'px',
    'rem',
    'svh',
    'svw',
    'vh',
    'vmax',
    'vmin',
    'vw',
    '%',
] as const;

const CSS_LENGTH_PATTERN = new RegExp(`^(-?\\d*\\.?\\d+)(${LENGTH_UNITS.join('|')})?$`);

// the argument types of the CSS colour functions: a number, a percentage
// or an angle, each also allowing `none`
const NUMBER = String.raw`-?\d*\.?\d+`;
const ANGLE = String.raw`(?:none|${NUMBER}(?:deg|grad|rad|turn)?)`;
const PERCENTAGE_OR_NUMBER = String.raw`(?:none|${NUMBER}%?)`;

// each function’s three arguments, then an optional alpha
const COLOR_FUNCTION_ARGUMENTS: Readonly<
    Record<string, readonly [string, string, string]>
> = {
    hsl: [ANGLE, PERCENTAGE_OR_NUMBER, PERCENTAGE_OR_NUMBER],
    hwb: [ANGLE, PERCENTAGE_OR_NUMBER, PERCENTAGE_OR_NUMBER],
    lab: [PERCENTAGE_OR_NUMBER, PERCENTAGE_OR_NUMBER, PERCENTAGE_OR_NUMBER],
    lch: [PERCENTAGE_OR_NUMBER, PERCENTAGE_OR_NUMBER, ANGLE],
    oklab: [PERCENTAGE_OR_NUMBER, PERCENTAGE_OR_NUMBER, PERCENTAGE_OR_NUMBER],
    oklch: [PERCENTAGE_OR_NUMBER, PERCENTAGE_OR_NUMBER, ANGLE],
    rgb: [PERCENTAGE_OR_NUMBER, PERCENTAGE_OR_NUMBER, PERCENTAGE_OR_NUMBER],
};

// Either the legacy syntax, commas between every argument, alpha included,
// or the modern one, spaces between the channels and a slash before alpha.
// CSS rejects a mix of the two, such as rgb(1, 2 3).
const COLOR_FUNCTION_PATTERNS = Object.entries(COLOR_FUNCTION_ARGUMENTS).map(
    ([name, [first, second, third]]) => {
        const alpha = PERCENTAGE_OR_NUMBER;
        const legacy = String.raw`${first}\s*,\s*${second}\s*,\s*${third}(?:\s*,\s*${alpha})?`;
        const modern = String.raw`${first}\s+${second}\s+${third}(?:\s*/\s*${alpha})?`;
        return new RegExp(
            // rgba() and hsla() are legacy aliases of rgb() and hsl()
            String.raw`^${name}${name === 'rgb' || name === 'hsl' ? 'a?' : ''}` +
                String.raw`\(\s*(?:${legacy}|${modern})\s*\)$`,
            'i',
        );
    },
);

const HEX_COLOR_PATTERN = /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i;

const ISO_DATE_PATTERN =
    /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;

export function isColor(value: string) {
    return (
        HEX_COLOR_PATTERN.test(value) ||
        COLOR_FUNCTION_PATTERNS.some((pattern) => pattern.test(value))
    );
}

export function isISODate(value: string) {
    if (!ISO_DATE_PATTERN.test(value)) return false;
    const time = Date.parse(value);
    if (Number.isNaN(time)) return false;
    // Date.parse rolls an impossible day (2027-02-30) over into the next month
    const [year, month, day] = value.slice(0, 10).split('-').map(Number);
    // setUTCFullYear, unlike Date.UTC, doesn’t read years 0–99 as 1900–1999
    const date = new Date(0);
    date.setUTCFullYear(year, month - 1, day);
    return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** the number in a CSS length, or null if it isn’t one */
export function parseCSSLength(value: string): null | { number: number; unit: string } {
    const match = CSS_LENGTH_PATTERN.exec(value.trim());
    if (match == null) return null;
    const number = Number(match[1]);
    const unit = match[2] ?? '';
    // only zero may leave out its unit
    if (unit === '' && number !== 0) return null;
    return { number, unit };
}

/**
 * A date for DatePicker, which reads a date without a time as midnight UTC
 * (the day before, west of UTC): that calendar day at local midday instead
 */
export function toLocalDate(value: string) {
    return /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value;
}

function isItem(value: JsonValue): value is ItemValue {
    if (value == null || typeof value !== 'object' || Array.isArray(value)) return false;
    const keys = Object.keys(value);
    return (
        keys.length === 2 &&
        typeof value.label === 'string' &&
        typeof value.value === 'string'
    );
}

/**
 * Why a value would break the component it’s passed to, or null if it
 * won’t: the JSON type its control’s kind takes, a finite number, a date
 * that parses, one of an enum’s options, and items that are all
 * { label, value } strings. Every render runs it, through sanitizeProps, so
 * it’s all a value has to pass to render; a share link’s values also go
 * through getValueError as the link loads.
 */
export function getShapeError(control: Control, value: JsonValue): null | string {
    switch (control.kind) {
        case 'boolean':
            return typeof value === 'boolean' ? null : 'must be true or false';
        case 'color':
        case 'css-length':
        case 'string':
            return typeof value === 'string' ? null : 'must be a string';
        case 'date':
            if (typeof value !== 'string') return 'must be a string';
            return isISODate(value) ? null : 'must be an ISO 8601 date';
        case 'enum':
            if (typeof value !== 'string') return 'must be a string';
            return control.options.includes(value)
                ? null
                : `must be one of ${control.options.join(', ')}`;
        case 'items':
            if (!Array.isArray(value)) return 'must be a list';
            return value.every(isItem) ? null : 'must hold only { label, value } strings';
        case 'number':
            return typeof value === 'number' && Number.isFinite(value)
                ? null
                : 'must be a number';
    }
}

/**
 * Why a value doesn’t fit its control, or null if it does. This is the
 * check a share link’s props are to go through as it loads (see “Sharing”
 * in plans/showcase-site.md for everything that covers): on top of
 * getShapeError, a string must parse as its kind (a colour as a hex code or
 * colour function, a length as a length), so nothing else, such as a
 * url(), reaches the CSS, and every value keeps within its control’s
 * limits.
 */
export function getValueError(control: Control, value: JsonValue): null | string {
    const shapeError = getShapeError(control, value);
    if (shapeError != null) return shapeError;
    // getShapeError has checked each value’s type; each case narrows it
    // again so the compiler can see that, rather than trusting a cast
    switch (control.kind) {
        case 'boolean':
        case 'date':
        case 'enum':
            return null;
        case 'color': {
            if (typeof value !== 'string') {
                return 'must be a hex colour or a colour function';
            }
            if (control.allowNone && value.trim().toLowerCase() === 'none') return null;
            return isColor(value) ? null : 'must be a hex colour or a colour function';
        }
        case 'css-length': {
            const length = typeof value === 'string' ? parseCSSLength(value) : null;
            if (length == null) return 'must be a CSS length, such as 12px or 1.5rem';
            return getRangeError(length.number, control.min, control.max);
        }
        case 'items': {
            const items = Array.isArray(value) ? value.filter(isItem) : [];
            const maxItems = control.maxItems ?? MAX_ITEMS;
            if (items.length > maxItems) return `must have at most ${maxItems} items`;
            const isTooLong = items.some(
                (item) =>
                    item.label.length > MAX_STRING_LENGTH ||
                    item.value.length > MAX_STRING_LENGTH,
            );
            return isTooLong
                ? `must have labels and values of at most ${MAX_STRING_LENGTH} characters`
                : null;
        }
        case 'number': {
            if (typeof value !== 'number') return 'must be a number';
            if (control.integer && !Number.isInteger(value)) {
                return 'must be a whole number';
            }
            return getRangeError(value, control.min, control.max);
        }
        case 'string': {
            const maxLength = control.maxLength ?? MAX_STRING_LENGTH;
            return typeof value === 'string' && value.length > maxLength
                ? `must be at most ${maxLength} characters`
                : null;
        }
    }
}

function getRangeError(value: number, min?: number, max?: number) {
    if (min != null && value < min) return `must be at least ${min}`;
    if (max != null && value > max) return `must be at most ${max}`;
    return null;
}

/** whether a value is the control’s default, so code can leave it out */
export function isDefaultValue(control: Control, value: JsonValue | undefined) {
    if (value === undefined) return true;
    if (control.default === undefined) return false;
    return isEqual(control.default as JsonValue, value);
}

export function isEqual(first: JsonValue, second: JsonValue): boolean {
    if (first === second) return true;
    if (
        first == null ||
        second == null ||
        typeof first !== 'object' ||
        typeof second !== 'object'
    ) {
        return false;
    }
    if (Array.isArray(first) || Array.isArray(second)) {
        return (
            Array.isArray(first) &&
            Array.isArray(second) &&
            first.length === second.length &&
            first.every((item, index) => isEqual(item, second[index]))
        );
    }
    const keys = Object.keys(first);
    return (
        keys.length === Object.keys(second).length &&
        keys.every(
            (key) => Object.hasOwn(second, key) && isEqual(first[key], second[key]),
        )
    );
}
