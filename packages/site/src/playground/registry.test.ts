import type { ActionSpec, EventPayload, NodeSpec } from '@acusti/uikit-stage';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { format, type FormatConfig } from 'oxfmt';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { getEntriesForPackage, getFillStyle, registry } from './entries.js';
import { printModule } from './jsx.js';
import {
    bindCallbacks,
    createRegistry,
    getCodeProps,
    getJSX,
    type RegistryEntry,
    sanitizeProps,
    validateNode,
    validateProps,
} from './registry.js';

const dropdown = registry.get('Dropdown')!;
const datePicker = registry.get('DatePicker')!;
const inputText = registry.get('InputText')!;

const ACTION: ActionSpec = { $action: [{ op: 'remove', target: '$self' }] };

describe('registry', () => {
    it('registers each Interface component under its package', () => {
        expect([...registry.keys()].toSorted()).toEqual([
            'CSSValueInput',
            'DatePicker',
            'Dropdown',
            'InputText',
        ]);
        expect(getEntriesForPackage('@acusti/dropdown')).toEqual([dropdown]);
        expect(getEntriesForPackage('@acusti/parsing')).toEqual([]);
    });

    it('gives every control a label, for the props panel', () => {
        for (const entry of registry.values()) {
            for (const [name, control] of Object.entries(entry.controls)) {
                expect(control.label, `${entry.type}.${name}`).toMatch(/\S/);
            }
        }
    });

    it('starts every entry from an example its own validator accepts', () => {
        for (const entry of registry.values()) {
            expect(validateProps(entry, entry.example), entry.type).toEqual([]);
        }
    });

    it('refuses an entry whose example doesn’t validate, or a repeated type', () => {
        const entry: RegistryEntry = { ...dropdown, example: { label: 1 } };
        expect(() => createRegistry([entry])).toThrow(/label: must be a string/);
        expect(() => createRegistry([dropdown, dropdown])).toThrow(
            /Two registry entries/,
        );
    });

    it('refuses a prop declared as both a control and a callback', () => {
        const entry: RegistryEntry = {
            ...dropdown,
            callbacks: { ...dropdown.callbacks, label: dropdown.callbacks.onOpen },
        };
        expect(() => createRegistry([entry])).toThrow(/both a control and a callback/);
    });
});

describe('sanitizeProps', () => {
    it('keeps only declared props, with values that fit their control', () => {
        expect(
            sanitizeProps(dropdown, {
                className: 'injected',
                dangerouslySetInnerHTML: { __html: '<img src=x onerror=alert(1)>' },
                isSearchable: 'yes',
                label: 'Ink',
                style: { background: 'url(https://example.com/beacon)' },
            }),
        ).toEqual({ actions: {}, values: { label: 'Ink' } });
    });

    it('binds actions only to declared callbacks', () => {
        expect(
            sanitizeProps(dropdown, {
                label: ACTION,
                onClick: ACTION,
                onSubmitItem: ACTION,
            }),
        ).toEqual({ actions: { onSubmitItem: ACTION }, values: {} });
    });

    it('drops a callback that isn’t an action', () => {
        expect(sanitizeProps(dropdown, { onSubmitItem: 'alert(1)' })).toEqual({
            actions: {},
            values: {},
        });
    });

    it('ignores inherited keys', () => {
        const props = Object.create({ label: 'inherited' }) as Record<string, string>;
        expect(sanitizeProps(dropdown, props).values).toEqual({});
        expect(sanitizeProps(dropdown, { toString: 'x' } as never).values).toEqual({});
    });
});

describe('validateProps', () => {
    it('accepts declared props and actions on declared callbacks', () => {
        expect(
            validateProps(dropdown, {
                isSearchable: true,
                items: [{ label: 'A', value: 'a' }],
                onSubmitItem: ACTION,
            }),
        ).toEqual([]);
    });

    it('rejects every undeclared prop, by name', () => {
        expect(
            validateProps(dropdown, {
                dangerouslySetInnerHTML: { __html: '' },
                label: 'Ink',
                style: {},
            }),
        ).toEqual([
            {
                message: 'isn’t a prop Dropdown declares',
                prop: 'dangerouslySetInnerHTML',
            },
            { message: 'isn’t a prop Dropdown declares', prop: 'style' },
        ]);
    });

    it('rejects a value that doesn’t fit its control’s kind', () => {
        expect(
            validateProps(datePicker, {
                defaultDateStart: 'url(https://example.com)',
                isRange: 'true',
            }),
        ).toEqual([
            { message: 'must be an ISO 8601 date', prop: 'defaultDateStart' },
            { message: 'must be true or false', prop: 'isRange' },
        ]);
    });

    it('rejects a callback that isn’t an action, and an action on a control', () => {
        expect(validateProps(dropdown, { label: ACTION, onSubmitItem: 'x' })).toEqual([
            { message: 'isn’t a callback, so it can’t be an action', prop: 'label' },
            { message: 'must be an action', prop: 'onSubmitItem' },
        ]);
    });

    it('rejects prop names the Stage reserves', () => {
        expect(validateProps(dropdown, { $self: 'x' })).toEqual([
            { message: 'is reserved for the Stage', prop: '$self' },
        ]);
    });
});

describe('validateNode', () => {
    const node = (spec: Partial<NodeSpec>): NodeSpec => ({
        id: 'n1',
        props: {},
        type: 'Dropdown',
        ...spec,
    });

    it('accepts a node of a known type with valid props', () => {
        expect(validateNode(registry, node({ props: { label: 'Ink' } }))).toEqual([]);
    });

    it('rejects an unknown type, a reserved id and children', () => {
        expect(validateNode(registry, node({ type: 'iframe' }))).toEqual([
            { message: 'has an unknown type, iframe', node: 'n1' },
        ]);
        expect(validateNode(registry, node({ id: '$self' }))).toEqual([
            { message: 'has an id the Stage reserves', node: '$self' },
        ]);
        expect(validateNode(registry, node({ children: ['text'] }))).toEqual([
            {
                message: 'Dropdown takes no children; its content goes through props',
                node: 'n1',
            },
        ]);
    });

    it('reports prop errors against the node', () => {
        expect(validateNode(registry, node({ props: { srcDoc: '<script>' } }))).toEqual([
            { message: 'isn’t a prop Dropdown declares', node: 'n1', prop: 'srcDoc' },
        ]);
    });
});

describe('code', () => {
    it('leaves out props equal to their defaults, and sorts the rest', () => {
        const sanitized = sanitizeProps(dropdown, {
            allowEmpty: true,
            isSearchable: false,
            label: 'Ink',
            openOnHover: true,
            placeholder: '',
        });
        expect(getCodeProps(dropdown, sanitized)).toEqual([
            ['label', 'Ink'],
            ['openOnHover', true],
        ]);
    });

    it('prints a dropdown’s items and trigger as its children', () => {
        const sanitized = sanitizeProps(dropdown, {
            items: [
                { label: 'Cyan', value: 'cyan' },
                { label: 'Same', value: 'Same' },
            ],
            trigger: 'Pick an ink',
        });
        expect(printModule(getJSX(dropdown, sanitized), [dropdown.import])).toBe(
            [
                `import Dropdown from '@acusti/dropdown';`,
                '',
                'export default function Example() {',
                '    return (',
                '        <Dropdown>',
                '            <button type="button">Pick an ink</button>',
                '            <ul>',
                '                <li data-ukt-value="cyan">Cyan</li>',
                '                <li data-ukt-value="Same">Same</li>',
                '            </ul>',
                '        </Dropdown>',
                '    );',
                '}',
                '',
            ].join('\n'),
        );
    });

    it('prints isRange={false}, since DatePicker infers a range from an end date', () => {
        const element = getJSX(
            datePicker,
            sanitizeProps(datePicker, { ...datePicker.example, isRange: false }),
        );
        expect(element.props).toContainEqual(['isRange', false]);
    });

    it('prints a placeholder only for a searchable dropdown, which shows one', () => {
        const props = { label: 'Ink', placeholder: 'Search…' };
        expect(getJSX(dropdown, sanitizeProps(dropdown, props)).props).toEqual([
            ['label', 'Ink'],
        ]);
        expect(
            getJSX(dropdown, sanitizeProps(dropdown, { ...props, isSearchable: true }))
                .props,
        ).toContainEqual(['placeholder', 'Search…']);
    });

    it('sorts props by code unit, whatever the locale', () => {
        const element = getJSX(datePicker, sanitizeProps(datePicker, datePicker.example));
        expect(element.props?.map(([name]) => name)).toEqual([
            'defaultDateEnd',
            'defaultDateStart',
            'isRange',
            'isTwoUp',
        ]);
    });

    it('leaves out data-ukt-value when every item’s value is its text', () => {
        const sanitized = sanitizeProps(dropdown, {
            items: [
                { label: 'Cyan', value: 'Cyan' },
                { label: 'Magenta', value: 'Magenta' },
            ],
        });
        expect(getJSX(dropdown, sanitized).children).toEqual([
            {
                children: [
                    { children: ['Cyan'], name: 'li', props: [] },
                    { children: ['Magenta'], name: 'li', props: [] },
                ],
                name: 'ul',
            },
        ]);
    });

    it('fills the Dropdown example’s trigger with the picked or typed value', () => {
        // an ink item’s value fills with its token, so P3 screens get the P3 ink
        expect(getFillStyle('#ffe600')).toEqual({
            '--playground-trigger-fill': 'var(--yellow)',
        });
        expect(getFillStyle('#FF0090')).toEqual({
            '--playground-trigger-fill': 'var(--magenta)',
        });
        // any other value fills as itself: CSS decides whether it’s a colour
        expect(getFillStyle('#2a6')).toEqual({ '--playground-trigger-fill': '#2a6' });
        expect(getFillStyle(' red ')).toEqual({ '--playground-trigger-fill': 'red' });
        expect(getFillStyle('oklch(70% 0.1 200)')).toEqual({
            '--playground-trigger-fill': 'oklch(70% 0.1 200)',
        });
        expect(getFillStyle(undefined)).toBeUndefined();
        expect(getFillStyle('  ')).toBeUndefined();
    });

    it('shows the picked item on the trigger once there is one', () => {
        const props = {
            items: [{ label: 'Magenta', value: 'magenta' }],
            trigger: 'Choose an ink',
        };
        const button = (values: Record<string, unknown>) =>
            getJSX(dropdown, sanitizeProps(dropdown, values as never)).children?.[0];
        expect(button(props)).toEqual({
            children: ['Choose an ink'],
            name: 'button',
            props: [['type', 'button']],
        });
        expect(button({ ...props, value: 'magenta' })).toEqual({
            children: ['Magenta'],
            name: 'button',
            props: [['type', 'button']],
        });
        // a value no item has leaves the trigger’s own text
        expect(button({ ...props, value: 'other' })).toMatchObject({
            children: ['Choose an ink'],
        });
        // and the live instance’s button says the same
        const rendered = (values: Record<string, unknown>) =>
            renderToStaticMarkup(
                dropdown.render(sanitizeProps(dropdown, values as never).values, {}),
            );
        expect(rendered(props)).toContain('>Choose an ink</button>');
        expect(rendered({ ...props, value: 'magenta' })).toContain('>Magenta</button>');
    });

    it('leaves out the trigger of a searchable dropdown, which has an input instead', () => {
        const sanitized = sanitizeProps(dropdown, {
            isSearchable: true,
            trigger: 'Open',
        });
        const element = getJSX(dropdown, sanitized);
        expect(element.props).toEqual([['isSearchable', true]]);
        expect(element.children).toEqual([{ children: [], name: 'ul' }]);
    });

    it('prints an action as the object it is', () => {
        const element = getJSX(
            dropdown,
            sanitizeProps(dropdown, { onSubmitItem: ACTION }),
        );
        expect(element.props).toEqual([['onSubmitItem', ACTION]]);
    });
});

describe('code and oxfmt', () => {
    // the repo’s own formatter settings, read from its config so this test
    // follows any change to them (overrides only cover other file types)
    const {
        $schema: _schema,
        overrides: _overrides,
        ...options
    } = JSON.parse(
        readFileSync(join(import.meta.dirname, '../../../../.oxfmtrc.json'), 'utf8'),
    ) as FormatConfig & { $schema?: string; overrides?: unknown };

    const variants: Array<[RegistryEntry, Record<string, unknown>]> = [
        ...[...registry.values()].map(
            (entry): [RegistryEntry, Record<string, unknown>] => [entry, entry.example],
        ),
        [inputText, { initialValue: 'Quarterly ink usage of the four colour proces' }],
        [
            inputText,
            { initialValue: 'Quarterly ink usage of the four colour process abc' },
        ],
        [inputText, { initialValue: "R&D, “quoted” and 'single'" }],
        [dropdown, { items: [{ label: 'A & B', value: 'a&b' }], trigger: 'Pick {one}' }],
        [dropdown, { label: 'Ink', onSubmitItem: ACTION, openOnHover: true }],
        [datePicker, { isRange: false, isTwoUp: true }],
    ];

    it.each(variants)('prints %s the way oxfmt formats it', async (entry, props) => {
        const code = printModule(getJSX(entry, sanitizeProps(entry, props as never)), [
            entry.import,
        ]);
        const result = await format('Example.tsx', code, options);
        expect(result.errors).toEqual([]);
        expect(code).toBe(result.code);
    });
});

describe('time zones', () => {
    const originalTZ = process.env.TZ;
    afterEach(() => {
        // assigning undefined would set it to the string 'undefined'
        if (originalTZ === undefined) delete process.env.TZ;
        else process.env.TZ = originalTZ;
    });

    it.each(['Pacific/Kiritimati', 'Pacific/Pago_Pago', 'UTC'])(
        'puts the example dates on the same calendar day in %s',
        (timeZone) => {
            process.env.TZ = timeZone;
            expect(
                new Date(datePicker.example.defaultDateStart as string).getDate(),
            ).toBe(12);
            expect(new Date(datePicker.example.defaultDateEnd as string).getDate()).toBe(
                19,
            );
        },
    );
});

describe('callbacks', () => {
    it('hands an action JSON, never the element or event', () => {
        const onCallback = vi.fn<(name: string, payload: EventPayload) => void>();
        const callbacks = bindCallbacks(dropdown, onCallback);
        callbacks.onSubmitItem({
            element: {},
            event: new Event('click'),
            label: 'Cyan',
            path: [{ label: 'Inks', value: 'inks' }],
            value: 'cyan',
        });
        expect(onCallback).toHaveBeenCalledWith('onSubmitItem', {
            item: {
                label: 'Cyan',
                path: [{ label: 'Inks', value: 'inks' }],
                value: 'cyan',
            },
            value: 'cyan',
        });
        const [, payload] = onCallback.mock.calls[0] as [string, unknown];
        expect(JSON.parse(JSON.stringify(payload))).toEqual(payload);
    });

    it('declares which props each callback keeps in step', () => {
        expect(dropdown.callbacks.onSubmitItem.syncProps?.({ value: 'cyan' })).toEqual({
            value: 'cyan',
        });
        expect(
            datePicker.callbacks.onChange.syncProps?.({
                value: { dateEnd: null, dateStart: '2027-01-01' },
            }),
        ).toEqual({ defaultDateEnd: undefined, defaultDateStart: '2027-01-01' });
        const onCallback = vi.fn<(name: string, payload: EventPayload) => void>();
        bindCallbacks(datePicker, onCallback).onChange({ dateStart: '2027-01-01' });
        expect(onCallback).toHaveBeenCalledWith('onChange', {
            value: { dateStart: '2027-01-01' },
        });
    });
});
