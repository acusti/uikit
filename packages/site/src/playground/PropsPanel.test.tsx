// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { JsonValue } from '@acusti/uikit-stage';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ControlsSchema } from './controls.js';
import PropsPanel, { formatDate } from './PropsPanel.js';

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
            <PropsPanel controls={controls} onChange={onChange} values={{ step: 2 }} />,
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
