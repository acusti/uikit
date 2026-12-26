// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { JsonValue } from '@acusti/uikit-stage';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ControlsSchema } from './controls.js';
import ColorField from './fields/ColorField.js';
import DateField from './fields/DateField.js';
import EnumField from './fields/EnumField.js';
import ItemsField from './fields/ItemsField.js';
import NumberField from './fields/NumberField.js';
import StringField from './fields/StringField.js';
import formatDate from './formatDate.js';
import PropsPanel from './PropsPanel.js';

const FIELDS = {
    color: ColorField,
    'css-length': NumberField,
    date: DateField,
    enum: EnumField,
    items: ItemsField,
    number: NumberField,
    string: StringField,
};

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

describe('formatDate', () => {
    it('shows a date alone as that calendar day, in any time zone', () => {
        expect(formatDate('2027-03-12')).toBe('12 Mar 2027');
        expect(formatDate('0099-01-01')).toBe('1 Jan 99');
    });
});

describe('PropsPanel', () => {
    const controls: ControlsSchema = {
        step: { default: 1, kind: 'number', label: 'Step', max: 10, min: 0.5 },
    };

    it('shows a number control’s default when it is unset', () => {
        render(
            <PropsPanel
                controls={controls}
                fields={FIELDS}
                onChange={vi.fn<(name: string, value: unknown) => void>()}
                values={{}}
            />,
        );
        expect(screen.getByRole('textbox', { name: 'Step' })).toHaveProperty(
            'value',
            '1',
        );
    });

    it('commits a valid number, and puts back the current value for one it rejects', () => {
        const onChange = vi.fn<(name: string, value: unknown) => void>();
        render(
            <PropsPanel
                controls={controls}
                fields={FIELDS}
                onChange={onChange}
                values={{ step: 2 }}
            />,
        );
        const field = screen.getByRole('textbox', { name: 'Step' });
        fireEvent.change(field, { target: { value: '3px' } });
        fireEvent.blur(field);
        expect(onChange).not.toHaveBeenCalled();
        // the same element, not a remount (which would lose Tab’s place in the
        // panel), showing the value that still applies
        expect(screen.getByRole('textbox', { name: 'Step' })).toBe(field);
        expect(field.isConnected).toBe(true);
        expect(field).toHaveProperty('value', '2');

        fireEvent.change(field, { target: { value: '4' } });
        fireEvent.blur(field);
        expect(onChange).toHaveBeenCalledWith('step', 4);
    });
});

describe('PropsPanel controls', () => {
    const everyKind: ControlsSchema = {
        accent: { kind: 'color', label: 'Accent' },
        due: { kind: 'date', label: 'Due' },
        gap: { kind: 'css-length', label: 'Gap', min: 0 },
        isOn: { kind: 'boolean', label: 'On' },
        items: { kind: 'items', label: 'Options' },
        size: { kind: 'enum', label: 'Size', options: ['small', 'large'] },
        steps: { integer: true, kind: 'number', label: 'Steps' },
        title: { kind: 'string', label: 'Title' },
    };

    function Harness({
        controls = everyKind,
        initial = {},
        onChange,
    }: {
        controls?: ControlsSchema;
        initial?: Record<string, JsonValue>;
        onChange?: (name: string, value: JsonValue | undefined) => void;
    }) {
        const [values, setValues] = useState<Record<string, JsonValue>>(initial);
        return (
            <PropsPanel
                controls={controls}
                fields={FIELDS}
                onChange={(name, value) => {
                    onChange?.(name, value);
                    setValues((current) => {
                        const next = { ...current };
                        if (value === undefined) delete next[name];
                        else next[name] = value;
                        return next;
                    });
                }}
                values={values}
            />
        );
    }

    it('gives every kind of control an accessible name', () => {
        render(<Harness />);
        expect(screen.getByRole('textbox', { name: 'Accent' })).toBeTruthy();
        expect(screen.getByRole('button', { name: /^Due/ })).toBeTruthy();
        expect(screen.getByRole('textbox', { name: 'Gap' })).toBeTruthy();
        expect(screen.getByRole('checkbox', { name: 'On' })).toBeTruthy();
        expect(screen.getByRole('group', { name: 'Options' })).toBeTruthy();
        expect(screen.getByRole('button', { name: /^Size/ })).toBeTruthy();
        expect(screen.getByRole('textbox', { name: 'Steps' })).toBeTruthy();
        expect(screen.getByRole('textbox', { name: 'Title' })).toBeTruthy();
    });

    it('commits a length only once it parses as one', () => {
        const onChange = vi.fn<(name: string, value: JsonValue | undefined) => void>();
        render(<Harness onChange={onChange} />);
        const gap = screen.getByRole('textbox', { name: 'Gap' });
        fireEvent.change(gap, { target: { value: 'twelve' } });
        fireEvent.blur(gap);
        expect(onChange).not.toHaveBeenCalled();
        fireEvent.change(gap, { target: { value: '12px' } });
        fireEvent.blur(gap);
        expect(onChange).toHaveBeenLastCalledWith('gap', '12px');
    });

    it('commits any colour CSS takes, not only those a share link may hold', () => {
        const onChange = vi.fn<(name: string, value: JsonValue | undefined) => void>();
        render(<Harness onChange={onChange} />);
        const accent = screen.getByRole('textbox', { name: 'Accent' });
        fireEvent.change(accent, { target: { value: '#ff00' } });
        expect(onChange).toHaveBeenLastCalledWith('accent', '#ff00');
        fireEvent.change(accent, { target: { value: 'tomato' } });
        expect(onChange).toHaveBeenLastCalledWith('accent', 'tomato');
    });

    it('pairs a colour control with a native colour picker that stays in sync', () => {
        const onChange = vi.fn<(name: string, value: JsonValue | undefined) => void>();
        render(<Harness initial={{ accent: '#f09' }} onChange={onChange} />);
        const picker = screen.getByLabelText<HTMLInputElement>('Pick Accent');
        expect(picker.type).toBe('color');
        expect(picker.value).toBe('#ff0099');
        fireEvent.change(picker, { target: { value: '#35c3ed' } });
        expect(onChange).toHaveBeenLastCalledWith('accent', '#35c3ed');
        expect(screen.getByRole('textbox', { name: 'Accent' })).toHaveProperty(
            'value',
            '#35c3ed',
        );
        // Clear unsets the colour and returns focus to the text field
        const clear = screen.getByRole('button', { name: 'Clear accent' });
        clear.focus();
        fireEvent.click(clear);
        expect(onChange).toHaveBeenLastCalledWith('accent', undefined);
        expect(screen.queryByRole('button', { name: 'Clear accent' })).toBeNull();
        expect(document.activeElement).toBe(
            screen.getByRole('textbox', { name: 'Accent' }),
        );
    });

    it('turns a 0-alpha colour picker event into none or unset instead of black', () => {
        const onChange = vi.fn<(name: string, value: JsonValue | undefined) => void>();
        render(
            <Harness
                controls={{
                    fill: { allowNone: true, kind: 'color', label: 'Fill' },
                    tint: { kind: 'color', label: 'Tint' },
                }}
                initial={{ fill: '#ff0090', tint: '#ff0090' }}
                onChange={onChange}
            />,
        );
        // happy-dom doesn’t implement <input type="color" alpha>, so its
        // value setter clamps non-hex strings to #000000; stub the getter to
        // simulate a browser with alpha support emitting 0-alpha on “No Color”
        const fillPicker = screen.getByLabelText<HTMLInputElement>('Pick Fill');
        Object.defineProperty(fillPicker, 'value', {
            configurable: true,
            get: () => 'color(srgb 0 0 0 / 0)',
        });
        fireEvent.change(fillPicker);
        expect(onChange).toHaveBeenLastCalledWith('fill', 'none');

        const tintPicker = screen.getByLabelText<HTMLInputElement>('Pick Tint');
        Object.defineProperty(tintPicker, 'value', {
            configurable: true,
            get: () => 'rgba(0, 0, 0, 0)',
        });
        fireEvent.change(tintPicker);
        expect(onChange).toHaveBeenLastCalledWith('tint', undefined);
    });

    it('normalises Safari color(srgb …) picker values to hex without clobbering the picker', () => {
        // define alpha on the prototype before mount so the test verifies
        // ColorSwatch enables alpha itself when the browser supports it
        const originalAlpha = Object.getOwnPropertyDescriptor(
            HTMLInputElement.prototype,
            'alpha',
        );
        const alphaValues = new WeakMap<HTMLInputElement, boolean>();
        Object.defineProperty(HTMLInputElement.prototype, 'alpha', {
            configurable: true,
            get() {
                return alphaValues.get(this as HTMLInputElement) ?? false;
            },
            set(next: boolean) {
                alphaValues.set(this as HTMLInputElement, Boolean(next));
            },
        });
        try {
            const onChange =
                vi.fn<(name: string, value: JsonValue | undefined) => void>();
            render(
                <Harness
                    controls={{
                        fill: { allowNone: true, kind: 'color', label: 'Fill' },
                    }}
                    initial={{ fill: '#ff0090' }}
                    onChange={onChange}
                />,
            );
            const picker = screen.getByLabelText<HTMLInputElement>('Pick Fill');
            expect(alphaValues.get(picker)).toBe(true);

            const writes: Array<string> = [];
            let stored = 'color(srgb 1 0 0.564706)';
            Object.defineProperty(picker, 'value', {
                configurable: true,
                get: () => stored,
                set: (next: string) => {
                    writes.push(next);
                    stored = next;
                },
            });

            stored = 'color(srgb 0 1 0)';
            fireEvent.change(picker);
            expect(onChange).toHaveBeenLastCalledWith('fill', '#00ff00');
            expect(
                screen.getByRole<HTMLInputElement>('textbox', { name: 'Fill' }).value,
            ).toBe('#00ff00');
            expect(writes).toEqual([]);

            stored = 'color(srgb 1 0 0.564706 / 0.501961)';
            fireEvent.change(picker);
            expect(onChange).toHaveBeenLastCalledWith('fill', '#ff009080');
            expect(
                screen.getByRole<HTMLInputElement>('textbox', { name: 'Fill' }).value,
            ).toBe('#ff009080');
            expect(writes).toEqual([]);

            // typing a different hex colour updates the picker externally
            fireEvent.change(screen.getByRole('textbox', { name: 'Fill' }), {
                target: { value: '#00b4d8' },
            });
            expect(writes).toEqual(['#00b4d8']);
        } finally {
            if (originalAlpha == null) {
                delete (HTMLInputElement.prototype as { alpha?: boolean }).alpha;
            } else {
                Object.defineProperty(HTMLInputElement.prototype, 'alpha', originalAlpha);
            }
        }
    });

    it('marks non-hex CSS colours indeterminate on the swatch, but keeps opaque rgb() active', () => {
        render(<Harness initial={{ accent: 'hsl(330 100% 50%)' }} />);
        const picker = screen.getByLabelText<HTMLInputElement>('Pick Accent');
        expect(picker.getAttribute('data-unset')).toBe('true');

        fireEvent.change(screen.getByRole('textbox', { name: 'Accent' }), {
            target: { value: 'rgb(255, 0, 0)' },
        });
        expect(picker.getAttribute('data-unset')).toBeNull();
        expect(picker.value).toBe('#ff0000');
    });

    it('allows none on a colour control only when allowNone is set', () => {
        const { escape } = CSS;
        vi.stubGlobal('CSS', {
            escape,
            supports: (_property: string, value?: string) => value !== 'none',
        });
        const onChange = vi.fn<(name: string, value: JsonValue | undefined) => void>();
        render(
            <Harness
                controls={{
                    fill: { allowNone: true, kind: 'color', label: 'Fill' },
                    tint: { kind: 'color', label: 'Tint' },
                }}
                onChange={onChange}
            />,
        );
        fireEvent.change(screen.getByRole('textbox', { name: 'Tint' }), {
            target: { value: 'none' },
        });
        expect(onChange).not.toHaveBeenCalled();
        fireEvent.change(screen.getByRole('textbox', { name: 'Fill' }), {
            target: { value: 'none' },
        });
        expect(onChange).toHaveBeenLastCalledWith('fill', 'none');
    });

    it('leaves a half-typed colour unapplied', () => {
        // happy-dom’s CSS.supports takes anything, so this stands in for a
        // browser’s colour parser (its CSS global is a getter that makes a
        // new object each time, so the global is replaced, not spied on)
        const { escape } = CSS;
        vi.stubGlobal('CSS', {
            escape,
            supports: (_property: string, value?: string) => value !== 'rgb(1',
        });
        const onChange = vi.fn<(name: string, value: JsonValue | undefined) => void>();
        render(<Harness onChange={onChange} />);
        const accent = screen.getByRole('textbox', { name: 'Accent' });
        fireEvent.change(accent, { target: { value: '#ff00' } });
        fireEvent.change(accent, { target: { value: 'rgb(1' } });
        expect(onChange).toHaveBeenLastCalledWith('accent', '#ff00');
    });

    it('keeps focus on a day picked in the date picker', async () => {
        const user = userEvent.setup();
        render(<Harness initial={{ due: '2027-03-12T12:00:00' }} />);
        // the picker renders once its dropdown opens
        await user.click(screen.getByRole('button', { name: /^Due/ }));
        const days = () =>
            [
                ...document.querySelectorAll<HTMLButtonElement>(
                    '.playground-control-date-picker button[data-date]',
                ),
            ].filter((button) => !button.disabled);
        const day = days()[19];
        day.focus();
        fireEvent.click(day);
        expect(screen.getByRole('button', { name: /^Due/ }).textContent).toBe(
            '20 Mar 2027',
        );
        expect(day.isConnected).toBe(true);
        expect(document.activeElement).toBe(day);
    });

    it('moves focus to the date’s button when Clear removes itself', () => {
        render(<Harness initial={{ due: '2027-03-12T12:00:00' }} />);
        const clear = screen.getByRole('button', { name: 'Clear due' });
        clear.focus();
        fireEvent.click(clear);
        expect(screen.queryByRole('button', { name: 'Clear due' })).toBeNull();
        const trigger = screen.getByRole('button', { name: /^Due/ });
        expect(trigger.textContent).toBe('None');
        expect(document.activeElement).toBe(trigger);
    });

    it('wires an instance-specific note into aria-describedby alongside a description', () => {
        render(
            <Harness
                controls={{
                    fill: {
                        description: 'SVG fill paint.',
                        kind: 'color',
                        label: 'Fill',
                        note: {
                            subject: 'badge.svg',
                            text: 'every shape sets its own fill.',
                            tone: 'muted',
                        },
                    },
                }}
            />,
        );
        const input = screen.getByRole('textbox', { name: 'Fill' });
        const ids = (input.getAttribute('aria-describedby') ?? '').split(/\s+/);
        expect(ids).toHaveLength(2);
        const text = ids.map((id) => document.getElementById(id)?.textContent).join(' ');
        expect(text).toContain('SVG fill paint.');
        expect(text).toContain('badge.svg: every shape sets its own fill.');
    });

    it('orders controls by order before kind', () => {
        render(
            <Harness
                controls={{
                    a11y: { kind: 'string', label: 'A11y', order: 1 },
                    paint: { kind: 'color', label: 'Paint' },
                }}
            />,
        );
        const fields = screen.getAllByRole('textbox');
        expect(fields.map((field) => field.getAttribute('id'))).toEqual([
            screen.getByRole('textbox', { name: 'Paint' }).getAttribute('id'),
            screen.getByRole('textbox', { name: 'A11y' }).getAttribute('id'),
        ]);
    });

    it('adds items with a label and value no other item has', () => {
        render(
            <Harness
                initial={{
                    items: [
                        { label: 'Item 2', value: 'item-2' },
                        { label: 'Item 3', value: 'item-3' },
                    ],
                }}
            />,
        );
        fireEvent.click(screen.getByRole('button', { name: 'Add item' }));
        fireEvent.click(screen.getByRole('button', { name: 'Remove item 1, Item 2' }));
        fireEvent.click(screen.getByRole('button', { name: 'Add item' }));
        const values = screen
            .getAllByRole<HTMLInputElement>('textbox', { name: /^Item \d value$/ })
            .map((field) => field.value);
        expect(new Set(values).size).toBe(values.length);
        expect(values).toEqual(['item-3', 'item-4', 'item-5']);
        const labels = screen
            .getAllByRole<HTMLInputElement>('textbox', { name: /^Item \d label$/ })
            .map((field) => field.value);
        expect(labels).toEqual(['Item 3', 'Item 4', 'Item 5']);
    });
});
