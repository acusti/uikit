// The props panel, built from the kit’s own components: Dropdown for enums,
// CSSValueInput for numbers and lengths, InputText for strings, DatePicker
// (in a Dropdown) for dates and a checkbox for booleans. The controls are a
// demo too.
import CSSValueInput from '@acusti/css-value-input';
import { DatePicker } from '@acusti/date-picker';
import Dropdown from '@acusti/dropdown';
import InputText from '@acusti/input-text';
import { Style } from '@acusti/sheets';
import type { JsonValue } from '@acusti/uikit-stage';
import uniquify from '@acusti/uniquify';
import { type ComponentType, useId, useRef, useState } from 'react';

import type { ColorSwatchProps } from './ColorSwatch.js';
import {
    type Control,
    type ControlKind,
    type ControlsSchema,
    type ItemValue,
    MAX_STRING_LENGTH,
    parseCSSLength,
    toLocalDate,
} from './controls.js';
import kitThemeSheet from './kit-theme.css?sheet';
import propsPanelSheet from './props-panel.css?sheet';
import type { ControlValues } from './registry.js';

type ChangeHandler = (name: string, value: JsonValue | undefined) => void;

type Props = {
    /**
     * Native colour-picker swatch for `kind: 'color'` controls. Injected rather
     * than statically imported so pages without colour controls (such as `/`)
     * don’t bundle the picker code; pass `ColorSwatch` on pages that use it.
     */
    colorSwatch?: ComponentType<ColorSwatchProps>;
    controls: ControlsSchema;
    /** a forked instance’s panel is disabled: its code is the source now */
    disabled?: boolean;
    onChange: ChangeHandler;
    values: ControlValues;
};

// fields first, then choices, then switches, then lists
const KIND_ORDER: ReadonlyArray<ControlKind> = [
    'string',
    'enum',
    'number',
    'css-length',
    'color',
    'date',
    'boolean',
    'items',
];

type FieldProps = {
    colorSwatch?: ComponentType<ColorSwatchProps>;
    control: Control;
    name: string;
    onChange: ChangeHandler;
    value: JsonValue | undefined;
};

export default function PropsPanel({
    colorSwatch,
    controls,
    disabled = false,
    onChange,
    values,
}: Props) {
    const entries = Object.entries(controls).toSorted(
        ([, first], [, second]) =>
            (first.order ?? 0) - (second.order ?? 0) ||
            KIND_ORDER.indexOf(first.kind) - KIND_ORDER.indexOf(second.kind),
    );
    return (
        <fieldset className="playground-props kit-theme" disabled={disabled}>
            <Style sheet={kitThemeSheet} />
            <Style sheet={propsPanelSheet} />
            <legend className="visually-hidden">Props</legend>
            {entries.map(([name, control]) => (
                <ControlField
                    colorSwatch={colorSwatch}
                    control={control}
                    key={name}
                    name={name}
                    onChange={onChange}
                    value={values[name]}
                />
            ))}
        </fieldset>
    );
}

function ControlField({
    colorSwatch: Swatch,
    control,
    name,
    onChange,
    value,
}: FieldProps) {
    const id = useId();
    // a number or length field, so a rejected value can be put back in place
    // (a remount would drop the focus of someone typing in it)
    const inputRef = useRef<HTMLInputElement>(null);
    const descriptionId = control.description == null ? undefined : `${id}-description`;
    const noteId = control.note == null ? undefined : `${id}-note`;
    const describedBy = [descriptionId, noteId].filter(Boolean).join(' ') || undefined;
    const description = (
        <>
            {descriptionId == null ? null : (
                <p className="playground-control-description" id={descriptionId}>
                    {control.description}
                </p>
            )}
            {control.note == null ? null : (
                <p
                    className="playground-control-note"
                    data-tone={control.note.tone}
                    id={noteId}
                >
                    {control.note.subject == null ? null : (
                        <>
                            <code className="playground-control-note-subject">
                                {control.note.subject}
                            </code>
                            :{' '}
                        </>
                    )}
                    {control.note.text}
                </p>
            )}
        </>
    );
    // a string is unset when it is emptied, unless the control’s default is
    // a string to go back to
    const setText = (text: string) =>
        onChange(name, text === '' && control.default === undefined ? undefined : text);

    switch (control.kind) {
        case 'boolean':
            return (
                <div className="playground-control playground-control-boolean">
                    <input
                        aria-describedby={describedBy}
                        checked={
                            typeof value === 'boolean'
                                ? value
                                : (control.default ?? false)
                        }
                        className="playground-control-checkbox"
                        id={id}
                        onChange={(event) => onChange(name, event.currentTarget.checked)}
                        type="checkbox"
                    />
                    <label className="playground-control-label" htmlFor={id}>
                        {control.label}
                    </label>
                    {description}
                </div>
            );
        case 'color': {
            const current = typeof value === 'string' ? value : (control.default ?? '');
            return (
                <div className="playground-control">
                    <label className="playground-control-label" htmlFor={id}>
                        {control.label}
                    </label>
                    <div className="playground-control-color">
                        {Swatch == null ? null : (
                            <Swatch
                                allowTransparent
                                aria-describedby={describedBy}
                                aria-label={`Pick ${control.label}`}
                                fallback="#141414"
                                onPick={(picked) =>
                                    onChange(
                                        name,
                                        picked ??
                                            (control.allowNone ? 'none' : undefined),
                                    )
                                }
                                value={current}
                            />
                        )}
                        {/*
                         * no discardOnEscape: each change is passed back as
                         * initialValue, which leaves Escape nothing to discard
                         */}
                        <InputText
                            aria-describedby={describedBy}
                            className="playground-control-input playground-control-input-mono"
                            id={id}
                            initialValue={current}
                            maxLength={40}
                            onChangeValue={(text) => {
                                // a colour applies once CSS takes it as one (or
                                // `none` for SVG paint props), so a half-typed one
                                // leaves the instance on its last colour
                                if (text !== '') {
                                    const isNone =
                                        control.allowNone &&
                                        text.trim().toLowerCase() === 'none';
                                    if (!isNone && !CSS.supports('color', text)) return;
                                }
                                setText(text);
                            }}
                            selectTextOnFocus
                        />
                        {current === '' ? null : (
                            <button
                                aria-label={`Clear ${control.label.toLowerCase()}`}
                                className="playground-control-button"
                                onClick={() => {
                                    document.getElementById(id)?.focus();
                                    onChange(name, undefined);
                                }}
                                type="button"
                            >
                                Clear
                            </button>
                        )}
                    </div>
                    {description}
                </div>
            );
        }
        case 'string':
            return (
                <div className="playground-control">
                    <label className="playground-control-label" htmlFor={id}>
                        {control.label}
                    </label>
                    {/*
                     * no discardOnEscape: each change is passed back as
                     * initialValue, which leaves Escape nothing to discard
                     */}
                    <InputText
                        aria-describedby={describedBy}
                        className="playground-control-input"
                        id={id}
                        initialValue={
                            typeof value === 'string' ? value : (control.default ?? '')
                        }
                        maxLength={control.maxLength ?? MAX_STRING_LENGTH}
                        onChangeValue={setText}
                        selectTextOnFocus
                    />
                    {description}
                </div>
            );
        case 'css-length':
        case 'number': {
            const isNumber = control.kind === 'number';
            // unset shows the default the component falls back to
            const shown = value ?? control.default;
            const current =
                typeof shown === 'number' || typeof shown === 'string'
                    ? String(shown)
                    : '';
            return (
                <div className="playground-control">
                    <CSSValueInput
                        aria-describedby={describedBy}
                        className="playground-control-css-value"
                        cssValueType={isNumber && control.integer ? 'integer' : 'length'}
                        label={control.label}
                        max={control.max}
                        min={control.min}
                        onSubmitValue={(submitted) => {
                            if (submitted.trim() === '') {
                                onChange(name, undefined);
                                return;
                            }
                            // CSSValueInput holds the value to min, max and
                            // whole numbers; what’s left is whether it parses
                            let next: null | number | string = null;
                            if (isNumber) {
                                const number = Number(submitted);
                                if (Number.isFinite(number)) next = number;
                            } else if (parseCSSLength(submitted) != null) {
                                next = submitted.trim();
                            }
                            if (next == null) {
                                // show the value that still applies, in the same input
                                if (inputRef.current != null) {
                                    inputRef.current.value = current;
                                }
                            } else {
                                onChange(name, next);
                            }
                        }}
                        ref={inputRef}
                        step={isNumber ? control.step : undefined}
                        unit={isNumber ? '' : undefined}
                        value={current}
                    />
                    {description}
                </div>
            );
        }
        case 'date':
            return (
                <DateField
                    control={control}
                    descriptionId={describedBy}
                    id={id}
                    onChange={(date) => onChange(name, date)}
                    value={typeof value === 'string' ? value : undefined}
                >
                    {description}
                </DateField>
            );
        case 'enum': {
            const current = typeof value === 'string' ? value : control.default;
            return (
                <div className="playground-control">
                    <span className="playground-control-label" id={`${id}-label`}>
                        {control.label}
                    </span>
                    <Dropdown
                        className="playground-control-dropdown"
                        onSubmitItem={(item) => onChange(name, item.value)}
                        value={current}
                    >
                        <button
                            aria-describedby={describedBy}
                            aria-labelledby={`${id}-label ${id}`}
                            className="playground-control-trigger"
                            id={id}
                            type="button"
                        >
                            {current ?? '—'}
                        </button>
                        <ul>
                            {control.options.map((option) => (
                                <li data-ukt-value={option} key={option}>
                                    {option}
                                </li>
                            ))}
                        </ul>
                    </Dropdown>
                    {description}
                </div>
            );
        }
        case 'items':
            return (
                <ItemsField
                    label={control.label}
                    maxItems={control.maxItems}
                    onChange={(items) => onChange(name, items)}
                    value={Array.isArray(value) ? (value as Array<ItemValue>) : []}
                >
                    {description}
                </ItemsField>
            );
    }
}

const MONTHS = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
];

type DateFieldProps = {
    children: React.ReactNode;
    control: Control;
    descriptionId?: string;
    id: string;
    onChange: (date: string | undefined) => void;
    value: string | undefined;
};

type ItemsFieldProps = {
    children: React.ReactNode;
    label: string;
    maxItems?: number;
    onChange: (items: Array<ItemValue>) => void;
    value: ReadonlyArray<ItemValue>;
};

/**
 * e.g. 12 Mar 2027, without Intl (so the server’s matches). A date-time
 * shows its day in the reader’s time zone; a date alone is that calendar day
 * everywhere (new Date() would read it as midnight UTC, the day before west
 * of UTC).
 */
export function formatDate(value: string) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        const [year, month, day] = value.split('-').map(Number);
        return `${day} ${MONTHS[month - 1]} ${year}`;
    }
    const date = new Date(value);
    return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

function DateField({
    children,
    control,
    descriptionId,
    id,
    onChange,
    value,
}: DateFieldProps) {
    // The picker is replaced when the date changes from outside it (Clear,
    // Reset, a sync), so it opens on that date’s month. A date picked in it
    // keeps it, and with it the focused day.
    const [pickerKey, setPickerKey] = useState(0);
    const [pickedDate, setPickedDate] = useState<string | undefined>();
    const [shownValue, setShownValue] = useState(value);
    if (value !== shownValue) {
        setShownValue(value);
        if (value !== pickedDate) {
            setPickerKey((count) => count + 1);
            // a new picker: a later return to the date it picked is a change too
            setPickedDate(undefined);
        }
    }

    return (
        <div className="playground-control">
            <span className="playground-control-label" id={`${id}-label`}>
                {control.label}
            </span>
            <div className="playground-control-date">
                <Dropdown className="playground-control-dropdown" hasItems={false}>
                    <button
                        aria-describedby={descriptionId}
                        aria-labelledby={`${id}-label ${id}`}
                        className="playground-control-trigger"
                        id={id}
                        type="button"
                    >
                        {value == null ? 'None' : formatDate(value)}
                    </button>
                    <div className="playground-control-date-picker">
                        <DatePicker
                            defaultDateStart={
                                value == null ? undefined : toLocalDate(value)
                            }
                            key={pickerKey}
                            onChange={({ dateStart }) => {
                                setPickedDate(dateStart);
                                onChange(dateStart);
                            }}
                        />
                    </div>
                </Dropdown>
                {value == null ? null : (
                    <button
                        aria-label={`Clear ${control.label.toLowerCase()}`}
                        className="playground-control-button"
                        onClick={() => {
                            // this button goes with the date: keep focus in the field
                            document.getElementById(id)?.focus();
                            onChange(undefined);
                        }}
                        type="button"
                    >
                        Clear
                    </button>
                )}
            </div>
            {children}
        </div>
    );
}

function ItemsField({ children, label, maxItems, onChange, value }: ItemsFieldProps) {
    const update = (index: number, change: Partial<ItemValue>) =>
        onChange(value.map((item, i) => (i === index ? { ...item, ...change } : item)));
    return (
        <fieldset className="playground-control playground-control-items">
            <legend className="playground-control-label">{label}</legend>
            <ol className="playground-control-items-list">
                {value.map((item, index) => (
                    // an item has no id of its own; its place in the list is it
                    // oxlint-disable-next-line react/no-array-index-key
                    <li className="playground-control-item" key={index}>
                        <InputText
                            aria-label={`Item ${index + 1} label`}
                            className="playground-control-input"
                            initialValue={item.label}
                            maxLength={MAX_STRING_LENGTH}
                            onChangeValue={(text) => update(index, { label: text })}
                        />
                        <InputText
                            aria-label={`Item ${index + 1} value`}
                            className="playground-control-input playground-control-input-mono"
                            initialValue={item.value}
                            maxLength={MAX_STRING_LENGTH}
                            onChangeValue={(text) => update(index, { value: text })}
                        />
                        <button
                            aria-label={`Remove item ${index + 1}, ${item.label}`}
                            className="playground-control-button"
                            onClick={() => onChange(value.filter((_, i) => i !== index))}
                            type="button"
                        >
                            ×
                        </button>
                    </li>
                ))}
            </ol>
            <button
                className="playground-control-button"
                disabled={maxItems != null && value.length >= maxItems}
                onClick={() => {
                    // the next number, made unique among the items there are
                    // (after a removal, Item 5 may already exist)
                    const number = value.length + 1;
                    const itemLabel = uniquify({
                        items: value.map((item) => item.label),
                        value: `Item ${number}`,
                    });
                    const itemValue = uniquify({
                        items: value.map((item) => item.value),
                        separator: '-',
                        value: `item-${number}`,
                    });
                    onChange([...value, { label: itemLabel, value: itemValue }]);
                }}
                type="button"
            >
                Add item
            </button>
            {children}
        </fieldset>
    );
}
