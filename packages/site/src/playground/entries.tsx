// The Interface components the Playground shows, each with the props a
// visitor can change. Content (a dropdown’s items, its trigger’s text, an
// input’s accessible name) is a prop like any other, so the Stage can edit
// it, and every callback turns what the component passes it into JSON.
import CSSValueInput from '@acusti/css-value-input';
import { DatePicker } from '@acusti/date-picker';
import Dropdown, { type Item, type StyleWithCustomProperties } from '@acusti/dropdown';
import InputText from '@acusti/input-text';
import type { EventPayload, JsonValue } from '@acusti/uikit-stage';
import type { ComponentProps, FocusEvent } from 'react';

import { type ItemValue, toLocalDate } from './controls.js';
import type { JSXElement, JSXNode } from './jsx.js';
import { createRegistry, defineEntry } from './registry.js';

function asItems(value: JsonValue | undefined) {
    return Array.isArray(value) ? (value as Array<ItemValue>) : [];
}

// a date-only value as that calendar day wherever the reader is
function asDate(value: JsonValue | undefined) {
    return typeof value === 'string' ? toLocalDate(value) : undefined;
}

function asString(value: JsonValue | undefined) {
    return typeof value === 'string' ? value : undefined;
}

// The Ink example’s fill: the picked (or, with allowCreate, typed) value,
// passed to the trigger as a custom property. playground.css reads it only
// as background-color and to pick ink or paper text, so a value that isn’t a
// colour is invalid at computed-value time and does nothing.
// The four ink items’ values fill with the site’s colour tokens instead,
// which switch to their Display P3 versions on a wide-gamut screen.
const INK_TOKENS: Readonly<Record<string, string>> = {
    '#141414': 'var(--ink)',
    '#35c3ed': 'var(--cyan)',
    '#ff0090': 'var(--magenta)',
    '#ffe600': 'var(--yellow)',
};

export function getFillStyle(
    value: string | undefined,
): StyleWithCustomProperties | undefined {
    const color = value?.trim();
    if (color == null || color === '') return undefined;
    const key = color.toLowerCase();
    return {
        '--playground-trigger-fill': Object.hasOwn(INK_TOKENS, key)
            ? INK_TOKENS[key]
            : color,
    };
}

// a custom trigger’s text: the picked item’s label once there is one, as a
// select shows its option
function getTriggerLabel(
    trigger: string,
    items: ReadonlyArray<ItemValue>,
    value: JsonValue | undefined,
) {
    return items.find((item) => item.value === value)?.label ?? trigger;
}

// A dropdown item submits its data-ukt-value, which only needs writing out
// when an item’s value differs from its text. Once one item has it, every
// item needs it: Dropdown then reads only marked elements as items.
function getItemsProps(items: ReadonlyArray<ItemValue>) {
    const isMarked = items.some(({ label, value }) => label !== value);
    return items.map(({ value }) => (isMarked ? { 'data-ukt-value': value } : {}));
}

/** Dropdown’s Item, as the JSON an action reads: its label, value and path */
function getItemPayload({ label, path, value }: Item): EventPayload {
    return {
        item: {
            label,
            path: path.map((entry) => ({ label: entry.label, value: entry.value })),
            value,
        },
        value,
    };
}

const dropdown = defineEntry<ComponentProps<typeof Dropdown>, 'items' | 'trigger'>({
    callbacks: {
        onActiveItem: {
            description: 'An item is highlighted, by the pointer or the arrow keys.',
            toPayload: getItemPayload,
        },
        onClose: { description: 'The dropdown closes.', toPayload: () => ({}) },
        onOpen: { description: 'The dropdown opens.', toPayload: () => ({}) },
        onSubmitItem: {
            description: 'An item is picked: clicked, or chosen with Enter or Space.',
            syncProps: ({ value }) => ({ value: asString(value) }),
            toPayload: getItemPayload,
        },
    },
    controls: {
        allowCreate: {
            default: false,
            description:
                'Text typed in the search field can be submitted as a new value: try a CSS colour.',
            kind: 'boolean',
            label: 'Allow create',
        },
        allowEmpty: { default: true, kind: 'boolean', label: 'Allow empty' },
        disabled: { default: false, kind: 'boolean', label: 'Disabled' },
        isSearchable: { default: false, kind: 'boolean', label: 'Searchable' },
        items: { kind: 'items', label: 'Items', maxItems: 30 },
        keepOpenOnSubmit: {
            default: false,
            kind: 'boolean',
            label: 'Keep open on submit',
        },
        label: { kind: 'string', label: 'Label', maxLength: 80 },
        openOnHover: { default: false, kind: 'boolean', label: 'Open on hover' },
        placeholder: {
            default: '',
            description: 'Shown in the search field while it’s empty.',
            kind: 'string',
            label: 'Placeholder',
            maxLength: 80,
        },
        trigger: {
            default: '',
            description:
                'A button with this text opens the dropdown, until an item is picked: then it shows that item. The code is a snapshot: in an app, keep value in state and render its label in the button. Not searchable only.',
            kind: 'string',
            label: 'Trigger text',
            maxLength: 80,
        },
        value: {
            description: 'The picked item’s value. Picking an item sets it.',
            kind: 'string',
            label: 'Value',
            maxLength: 500,
        },
    },
    example: {
        isSearchable: true,
        items: [
            { label: 'Cyan', value: '#35c3ed' },
            { label: 'Magenta', value: '#ff0090' },
            { label: 'Yellow', value: '#ffe600' },
            { label: 'Key (black)', value: '#141414' },
        ],
        label: 'Ink',
        placeholder: 'Search inks…',
        // shown, and printed, once Searchable is unchecked
        trigger: 'Choose an ink',
    },
    import: { exportName: 'default', localName: 'Dropdown', source: '@acusti/dropdown' },
    packageName: '@acusti/dropdown',
    render: ({ items, trigger, ...values }, callbacks) => {
        const triggerText = asString(trigger);
        const hasTrigger =
            triggerText != null && triggerText !== '' && values.isSearchable !== true;
        const itemsProps = getItemsProps(asItems(items));
        const body = (
            <ul>
                {asItems(items).map((item, index) => (
                    <li key={index} {...itemsProps[index]}>
                        {item.label}
                    </li>
                ))}
            </ul>
        );
        // a picked ink fills the trigger: site styling, so it stays out of
        // the code view
        const style = getFillStyle(asString(values.value));
        // two children (a trigger, then the body) or one: never a null in
        // between, which Dropdown would count as a child
        return hasTrigger ? (
            <Dropdown {...values} {...callbacks} style={style}>
                <button type="button">
                    {getTriggerLabel(triggerText, asItems(items), values.value)}
                </button>
                {body}
            </Dropdown>
        ) : (
            <Dropdown {...values} {...callbacks} style={style}>
                {body}
            </Dropdown>
        );
    },
    toJSX: (props) => {
        const values = Object.fromEntries(props);
        const trigger = asString(values.trigger);
        const isSearchable = values.isSearchable === true;
        const children: Array<JSXNode> = [];
        if (trigger != null && trigger !== '' && !isSearchable) {
            children.push({
                children: [getTriggerLabel(trigger, asItems(values.items), values.value)],
                name: 'button',
                props: [['type', 'button']],
            });
        }
        const items = asItems(values.items);
        const itemsProps = getItemsProps(items);
        children.push({
            children: items.map((item, index): JSXElement => ({
                children: [item.label],
                name: 'li',
                props: Object.entries(itemsProps[index]),
            })),
            name: 'ul',
        });
        return {
            children,
            name: 'Dropdown',
            // the trigger is a child, and only a search field shows a placeholder
            props: props.filter(
                ([name]) =>
                    name !== 'items' &&
                    name !== 'trigger' &&
                    (name !== 'placeholder' || isSearchable),
            ),
        };
    },
    type: 'Dropdown',
});

const datePicker = defineEntry<ComponentProps<typeof DatePicker>>({
    callbacks: {
        onChange: {
            description: 'A date is picked: the start, then (for a range) the end.',
            syncProps: ({ value }) => {
                const dates = value as { dateEnd?: null | string; dateStart: string };
                return {
                    defaultDateEnd: dates.dateEnd ?? undefined,
                    defaultDateStart: dates.dateStart,
                };
            },
            toPayload: ({
                dateEnd,
                dateStart,
            }: {
                dateEnd?: null | string;
                dateStart: string;
            }): EventPayload => ({
                // dateEnd is null while a range waits for its end, and left out
                // when the picker isn’t a range
                value: dateEnd === undefined ? { dateStart } : { dateEnd, dateStart },
            }),
        },
    },
    controls: {
        defaultDateStart: { kind: 'date', label: 'Start date', remount: true },
        defaultDateEnd: { kind: 'date', label: 'End date', remount: true },
        // No default: DatePicker’s own is `defaultDateEnd != null`. Were false
        // the default, the code would leave out isRange={false}, and the
        // pasted picker would infer a range from its defaultDateEnd.
        isRange: { kind: 'boolean', label: 'Range' },
        isTwoUp: { default: false, kind: 'boolean', label: 'Two months' },
        showEndInitially: {
            default: false,
            description: 'Opens on the end date’s month rather than the start’s.',
            kind: 'boolean',
            label: 'Show end first',
            remount: true,
        },
        useMonthAbbreviations: {
            default: false,
            kind: 'boolean',
            label: 'Abbreviate months',
        },
    },
    // local midday (no offset), so the dates are the same calendar days in
    // every time zone, and the prerendered page matches the browser’s
    example: {
        defaultDateEnd: '2027-03-19T12:00:00',
        defaultDateStart: '2027-03-12T12:00:00',
        isRange: true,
        isTwoUp: true,
    },
    import: {
        exportName: 'DatePicker',
        localName: 'DatePicker',
        source: '@acusti/date-picker',
    },
    packageName: '@acusti/date-picker',
    render: ({ defaultDateEnd, defaultDateStart, ...values }, callbacks) => (
        <DatePicker
            {...values}
            defaultDateEnd={asDate(defaultDateEnd)}
            defaultDateStart={asDate(defaultDateStart)}
            onChange={callbacks.onChange}
        />
    ),
    type: 'DatePicker',
});

const inputText = defineEntry<ComponentProps<typeof InputText>>({
    callbacks: {
        // synced on blur, not on each change: a new initialValue is the value
        // discardOnEscape goes back to, and Escape restores it before blurring
        onBlur: {
            description: 'The field loses focus, with its text committed.',
            syncProps: ({ value }) => ({ initialValue: asString(value) }),
            toPayload: (event: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => ({
                value: event.currentTarget.value,
            }),
        },
        onChangeValue: {
            description: 'The text changes.',
            toPayload: (value: string) => ({ value }),
        },
    },
    controls: {
        'aria-label': {
            description: 'The field’s accessible name, when no <label> names it.',
            kind: 'string',
            label: 'Accessible name',
            maxLength: 80,
        },
        disabled: { default: false, kind: 'boolean', label: 'Disabled' },
        discardOnEscape: { default: false, kind: 'boolean', label: 'Discard on Escape' },
        doubleClickToEdit: {
            default: false,
            kind: 'boolean',
            label: 'Double-click to edit',
        },
        initialValue: {
            default: '',
            description: 'Leaving the field sets it to what you typed.',
            kind: 'string',
            label: 'Value',
        },
        maxLength: {
            integer: true,
            kind: 'number',
            label: 'Max length',
            max: 500,
            min: 1,
        },
        multiLine: { default: false, kind: 'boolean', label: 'Multiple lines' },
        placeholder: { default: '', kind: 'string', label: 'Placeholder', maxLength: 80 },
        selectTextOnFocus: { default: false, kind: 'boolean', label: 'Select on focus' },
        type: {
            default: 'text',
            kind: 'enum',
            label: 'Type',
            options: ['text', 'email', 'number', 'password', 'search', 'tel', 'url'],
        },
    },
    example: {
        'aria-label': 'Report title',
        discardOnEscape: true,
        doubleClickToEdit: true,
        initialValue: 'Quarterly ink usage',
        selectTextOnFocus: true,
    },
    import: {
        exportName: 'default',
        localName: 'InputText',
        source: '@acusti/input-text',
    },
    packageName: '@acusti/input-text',
    render: (values, callbacks) => <InputText {...values} {...callbacks} />,
    type: 'InputText',
});

const cssValueInput = defineEntry<ComponentProps<typeof CSSValueInput>>({
    callbacks: {
        onSubmitValue: {
            description: 'A value is committed: with Enter, an arrow key, or on blur.',
            syncProps: ({ value }) => ({ value: asString(value) }),
            toPayload: (value: string) => ({ value }),
        },
    },
    controls: {
        allowEmpty: { default: true, kind: 'boolean', label: 'Allow empty' },
        cssValueType: {
            default: 'length',
            kind: 'enum',
            label: 'Value type',
            options: ['length', 'angle', 'integer', 'percent', 'time'],
        },
        disabled: { default: false, kind: 'boolean', label: 'Disabled' },
        label: { kind: 'string', label: 'Label', maxLength: 80 },
        max: { kind: 'number', label: 'Max', max: 1e6, min: -1e6 },
        min: { kind: 'number', label: 'Min', max: 1e6, min: -1e6 },
        placeholder: { default: '', kind: 'string', label: 'Placeholder', maxLength: 80 },
        step: { default: 1, kind: 'number', label: 'Step', max: 1000, min: 0.001 },
        unit: {
            description: 'Added to a bare number. Defaults to the value type’s unit.',
            kind: 'string',
            label: 'Unit',
            maxLength: 8,
        },
        value: {
            description: 'Committing a value in the field sets it.',
            kind: 'string',
            label: 'Value',
            maxLength: 80,
        },
    },
    example: { label: 'Rule weight', min: 0, step: 0.5, value: '3px' },
    import: {
        exportName: 'default',
        localName: 'CSSValueInput',
        source: '@acusti/css-value-input',
    },
    packageName: '@acusti/css-value-input',
    render: (values, callbacks) => (
        <CSSValueInput {...values} onSubmitValue={callbacks.onSubmitValue} />
    ),
    type: 'CSSValueInput',
});

/** every registered component, by its NodeSpec type */
export const registry = createRegistry([dropdown, datePicker, inputText, cssValueInput]);

/** the registered components from a package, e.g. for its page’s Playgrounds */
export function getEntriesForPackage(packageName: string) {
    return [...registry.values()].filter((entry) => entry.packageName === packageName);
}
