import Dropdown, { type Item, type StyleWithCustomProperties } from '@acusti/dropdown';
import type { EventPayload, JsonValue } from '@acusti/uikit-stage';
import type { ComponentProps } from 'react';

import type { ItemValue } from '../controls.js';
import ItemsField from '../fields/ItemsField.js';
import StringField from '../fields/StringField.js';
import {
    INDENT,
    type JSXElement,
    JSXExpression,
    type JSXNode,
    PRINT_WIDTH,
    printString,
    printValue,
} from '../jsx.js';
import { defineEntry } from '../registry.js';
import { dropdownControls } from './dropdownControls.js';
import { asItems, asString } from './values.js';

// The Ink example’s fill: the picked (or, with allowCreate, typed) value,
// set as Dropdown’s --uktdd-trigger-bg-color and printed in the code with
// the rest of the example, so the code fills its trigger wherever it runs.
// Dropdown reads it only as the trigger’s background-color and to pick its
// text, so a value that isn’t a colour is invalid at computed-value time
// and does nothing.
export function getFillStyle(
    value: string | undefined,
): StyleWithCustomProperties | undefined {
    const color = value?.trim();
    if (color == null || color === '') return undefined;
    return { '--uktdd-trigger-bg-color': color };
}

// a button trigger’s text: the picked item’s label once there is one, as a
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

const entry = defineEntry<ComponentProps<typeof Dropdown>, 'items' | 'trigger'>({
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
    controls: dropdownControls,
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
    fields: { items: ItemsField, string: StringField },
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
        // a picked ink fills the trigger, and the code shows how
        const style = getFillStyle(asString(values.value));
        // two children (a trigger, then the body) or one: never a null in
        // between, which Dropdown would count as a child
        return hasTrigger ? (
            <Dropdown {...values} {...callbacks} style={style}>
                {getTriggerLabel(triggerText, asItems(items), values.value)}
                {body}
            </Dropdown>
        ) : (
            <Dropdown {...values} {...callbacks} style={style}>
                {body}
            </Dropdown>
        );
    },
    // a working demo: the picked ink is state, which the handler sets and
    // the trigger’s text, the value and the fill read; it starts where the
    // props panel has it, so the code is a snapshot of the instance
    toJSX: (props) => {
        const values = Object.fromEntries(props);
        const trigger = asString(values.trigger);
        const isSearchable = values.isSearchable === true;
        const items = asItems(values.items);
        const picked = asString(values.value);
        // a spec (from the Stage) whose submit runs an action prints it as
        // is, and the value it set: there’s no state for a handler to set
        if (Object.hasOwn(values, 'onSubmitItem')) {
            return getStaticDropdownJSX(props);
        }
        const hasPick = picked != null && picked !== '';
        // a search field shows the picked item itself, so the state is its
        // value; a button trigger needs its label too
        const isLabelled = !isSearchable && trigger != null && trigger !== '';
        let initial: JsonValue | undefined;
        if (hasPick) {
            initial = isLabelled
                ? {
                      // as the instance labels it: the trigger text for a
                      // value no item has
                      label: getTriggerLabel(trigger, items, picked),
                      value: picked,
                  }
                : picked;
        }
        // optional chaining only while nothing is picked
        let ink = 'ink';
        if (isLabelled) ink = hasPick ? 'ink.value' : 'ink?.value';
        const children: Array<JSXNode> = [];
        // text as the first child: Dropdown renders the trigger button for
        // it, which its --uktdd-trigger-bg-color fills
        if (isLabelled) {
            children.push(
                new JSXExpression(
                    hasPick ? 'ink.label' : `ink?.label ?? ${printString(trigger)}`,
                ),
            );
        }
        const itemsProps = getItemsProps(items);
        children.push({
            children: items.map((item, index): JSXElement => ({
                children: [item.label],
                name: 'li',
                props: Object.entries(itemsProps[index]),
            })),
            name: 'ul',
        });
        const statePrefix = 'const [ink, setInk] = useState';
        let state = isLabelled
            ? `${statePrefix}<{ label: string; value: string }>();`
            : `${statePrefix}<string>();`;
        if (initial != null) {
            const width = PRINT_WIDTH - INDENT.length - statePrefix.length - 3;
            state = `${statePrefix}(${printValue(initial, '', width)});`;
        }
        const element: JSXElement = {
            children,
            name: 'Dropdown',
            // the trigger is a child, only a search field shows a placeholder,
            // and the value is the state’s
            props: [
                ...props.filter(
                    ([name]) =>
                        name !== 'items' &&
                        name !== 'onSubmitItem' &&
                        name !== 'trigger' &&
                        name !== 'value' &&
                        (name !== 'placeholder' || isSearchable),
                ),
                [
                    'onSubmitItem',
                    new JSXExpression(
                        isLabelled
                            ? '({ label, value }) => setInk({ label, value })'
                            : '({ value }) => setInk(value)',
                    ),
                ] as const,
                [
                    'style',
                    new JSXExpression(`{ '--uktdd-trigger-bg-color': ${ink} }`),
                ] as const,
                ['value', new JSXExpression(ink)] as const,
            ].toSorted(([first], [second]) => (first < second ? -1 : 1)),
        };
        return {
            element,
            imports: [{ exportName: 'useState', localName: 'useState', source: 'react' }],
            statements: [state],
        };
    },
    type: 'Dropdown',
});

// the Dropdown example’s JSX with its props as values, not state
function getStaticDropdownJSX(props: ReadonlyArray<readonly [string, JsonValue]>) {
    const values = Object.fromEntries(props);
    const trigger = asString(values.trigger);
    const isSearchable = values.isSearchable === true;
    const items = asItems(values.items);
    const children: Array<JSXNode> = [];
    if (trigger != null && trigger !== '' && !isSearchable) {
        children.push(getTriggerLabel(trigger, items, values.value));
    }
    const itemsProps = getItemsProps(items);
    children.push({
        children: items.map((item, index): JSXElement => ({
            children: [item.label],
            name: 'li',
            props: Object.entries(itemsProps[index]),
        })),
        name: 'ul',
    });
    const fill = getFillStyle(asString(values.value))?.['--uktdd-trigger-bg-color'];
    return {
        children,
        name: 'Dropdown',
        props: [
            ...props.filter(
                ([name]) =>
                    name !== 'items' &&
                    name !== 'trigger' &&
                    (name !== 'placeholder' || isSearchable),
            ),
            ...(typeof fill === 'string'
                ? [['style', { '--uktdd-trigger-bg-color': fill }] as const]
                : []),
        ],
    };
}

export default entry;
