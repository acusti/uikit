import { describe, expect, it } from 'vitest';

import {
    type Control,
    getShapeError,
    getValueError,
    isColor,
    isDefaultValue,
    isISODate,
    MAX_ITEMS,
    MAX_STRING_LENGTH,
    parseCSSLength,
    toLocalDate,
} from './controls.js';

describe('parseCSSLength', () => {
    it('reads the number and unit of a length', () => {
        expect(parseCSSLength('12px')).toEqual({ number: 12, unit: 'px' });
        expect(parseCSSLength('-1.5rem')).toEqual({ number: -1.5, unit: 'rem' });
        expect(parseCSSLength('.5em')).toEqual({ number: 0.5, unit: 'em' });
        expect(parseCSSLength('50%')).toEqual({ number: 50, unit: '%' });
        expect(parseCSSLength(' 3px ')).toEqual({ number: 3, unit: 'px' });
    });

    it('lets only zero leave out its unit', () => {
        expect(parseCSSLength('0')).toEqual({ number: 0, unit: '' });
        expect(parseCSSLength('12')).toBeNull();
    });

    it('rejects anything else', () => {
        for (const value of [
            '',
            'px',
            '12deg',
            'calc(1px + 2px)',
            'url(https://example.com/x.png)',
            '1px; background: red',
            'var(--x)',
            '12 px',
            '1.px',
        ]) {
            expect(parseCSSLength(value), value).toBeNull();
        }
    });
});

describe('isColor', () => {
    it('accepts hex codes and colour functions with numeric arguments', () => {
        for (const value of [
            '#fff',
            '#ff0090',
            '#ff009080',
            'rgb(255 0 144)',
            'rgb(255, 0, 144)',
            'rgba(255, 0, 144, 0.5)',
            'rgb(255 0 144 / 0.5)',
            'hsl(330deg 100% 50% / 50%)',
            'oklch(65% 0.292 357.5)',
        ]) {
            expect(isColor(value), value).toBe(true);
        }
    });

    it('rejects named colours, urls and anything that could carry more CSS', () => {
        for (const value of [
            'red',
            '#ff00f',
            'rgb(var(--x) 0 0)',
            'url(https://example.com/x.png)',
            'rgb(1 2 3); background: url(x)',
            'oklch(65% 0.292)',
            'rgb(10deg 0 0)',
            'oklch(65% 0.292deg 357.5)',
            'rgb(1 2 3 / 10deg)',
            'rgb(1, 2 3)',
            'rgb(1. 2 3)',
            'rgb(1 2 3, 0.5)',
            'rgb(1, 2, 3 / 0.5)',
        ]) {
            expect(isColor(value), value).toBe(false);
        }
    });
});

describe('toLocalDate', () => {
    it('reads a date alone as local midday, so it stays that calendar day', () => {
        expect(toLocalDate('2027-03-12')).toBe('2027-03-12T12:00:00');
        expect(new Date(toLocalDate('2027-03-12')).getDate()).toBe(12);
        expect(toLocalDate('2027-03-12T00:00:00.000Z')).toBe('2027-03-12T00:00:00.000Z');
    });
});

describe('isISODate', () => {
    it('accepts ISO 8601 dates and date-times', () => {
        expect(isISODate('2027-03-12')).toBe(true);
        expect(isISODate('2027-03-12T12:00:00.000Z')).toBe(true);
        expect(isISODate('2027-03-12T12:00+02:00')).toBe(true);
        expect(isISODate('0099-12-31')).toBe(true);
    });

    it('rejects other formats and impossible days', () => {
        expect(isISODate('March 12, 2027')).toBe(false);
        expect(isISODate('2027-02-30')).toBe(false);
        expect(isISODate('2027-13-01')).toBe(false);
        expect(isISODate('12/03/2027')).toBe(false);
    });
});

describe('getShapeError', () => {
    // the format and limit checks on top of these are getValueError’s: a
    // visitor may type past them in their own page
    const cases: Array<[Control, Array<unknown>, Array<unknown>]> = [
        [{ kind: 'boolean', label: 'B' }, [true], ['true', 0, null]],
        [{ kind: 'color', label: 'C' }, ['#000', 'tomato', 'url(x)', ''], [0, null]],
        [
            { kind: 'css-length', label: 'L', max: 100, min: 0 },
            ['10px', '-1px', '101px', 'calc(1px + 2px)'],
            [10, null],
        ],
        [{ kind: 'date', label: 'D' }, ['2027-01-01'], ['tomorrow', '2027-02-30', 1]],
        [{ kind: 'enum', label: 'E', options: ['a', 'b'] }, ['a'], ['c', '', 1]],
        [
            { integer: true, kind: 'number', label: 'N', max: 10, min: 1 },
            [0, 11, 3.5],
            ['5', Number.NaN, Number.POSITIVE_INFINITY, null],
        ],
        [{ kind: 'string', label: 'S', maxLength: 3 }, ['', 'abcd'], [1, null]],
        [
            { kind: 'items', label: 'Items', maxItems: 1 },
            [
                [],
                [
                    { label: 'A', value: 'a' },
                    { label: 'x'.repeat(MAX_STRING_LENGTH + 1), value: 'b' },
                ],
            ],
            ['a', [{ label: 'A' }], [{ label: 'A', value: 1 }], [null]],
        ],
    ];

    it.each(cases)('checks a %o control', (control, valid, invalid) => {
        for (const value of valid) {
            expect(
                getShapeError(control, value as never),
                JSON.stringify(value),
            ).toBeNull();
        }
        for (const value of invalid) {
            expect(getShapeError(control, value as never), JSON.stringify(value)).toEqual(
                expect.any(String),
            );
        }
    });
});

describe('getValueError', () => {
    const cases: Array<[Control, Array<unknown>, Array<unknown>]> = [
        [{ kind: 'boolean', label: 'B' }, [true, false], ['true', 0, null]],
        [{ kind: 'color', label: 'C' }, ['#000'], ['red', 'none', 0]],
        [{ allowNone: true, kind: 'color', label: 'C' }, ['#000', 'none'], ['red', 0]],
        [
            { kind: 'css-length', label: 'L', max: 100, min: 0 },
            ['10px', '0', '100%'],
            ['-1px', '101px', 10, 'url(x)'],
        ],
        [{ kind: 'date', label: 'D' }, ['2027-01-01'], ['tomorrow', 20_270_101]],
        [{ kind: 'enum', label: 'E', options: ['a', 'b'] }, ['a', 'b'], ['c', '', 1]],
        [
            { kind: 'number', label: 'N', max: 10, min: 1 },
            [1, 5.5, 10],
            [0, 11, '5', Number.NaN, Number.POSITIVE_INFINITY],
        ],
        [{ integer: true, kind: 'number', label: 'I' }, [3], [3.5]],
        [{ kind: 'string', label: 'S', maxLength: 3 }, ['', 'abc'], ['abcd', 1, null]],
        [
            { kind: 'items', label: 'Items', maxItems: 2 },
            [[], [{ label: 'A', value: 'a' }]],
            [
                'a',
                [{ label: 'A' }],
                [{ label: 'A', value: 1 }],
                [{ extra: true, label: 'A', value: 'a' }],
                [
                    { label: 'A', value: 'a' },
                    { label: 'B', value: 'b' },
                    { label: 'C', value: 'c' },
                ],
            ],
        ],
    ];

    it.each(cases)('checks a %o control', (control, valid, invalid) => {
        for (const value of valid) {
            expect(
                getValueError(control, value as never),
                JSON.stringify(value),
            ).toBeNull();
        }
        for (const value of invalid) {
            expect(getValueError(control, value as never), JSON.stringify(value)).toEqual(
                expect.any(String),
            );
        }
    });

    it('caps strings and lists that set no limit of their own', () => {
        const string: Control = { kind: 'string', label: 'S' };
        expect(getValueError(string, 'x'.repeat(MAX_STRING_LENGTH))).toBeNull();
        expect(getValueError(string, 'x'.repeat(MAX_STRING_LENGTH + 1))).not.toBeNull();
        const items: Control = { kind: 'items', label: 'I' };
        const item = { label: 'A', value: 'a' };
        expect(getValueError(items, Array(MAX_ITEMS).fill(item))).toBeNull();
        expect(getValueError(items, Array(MAX_ITEMS + 1).fill(item))).not.toBeNull();
        expect(
            getValueError(items, [
                { label: 'x'.repeat(MAX_STRING_LENGTH + 1), value: 'a' },
            ]),
        ).not.toBeNull();
    });
});

describe('isDefaultValue', () => {
    it('compares by value, deeply', () => {
        const control: Control = {
            default: [{ label: 'A', value: 'a' }],
            kind: 'items',
            label: 'I',
        };
        expect(isDefaultValue(control, [{ label: 'A', value: 'a' }])).toBe(true);
        expect(isDefaultValue(control, [{ label: 'A', value: 'b' }])).toBe(false);
        expect(isDefaultValue(control, [])).toBe(false);
    });

    it('treats an unset value as the default, and any value as set when there is none', () => {
        expect(isDefaultValue({ kind: 'string', label: 'S' }, undefined)).toBe(true);
        expect(isDefaultValue({ kind: 'string', label: 'S' }, '')).toBe(false);
        expect(isDefaultValue({ default: '', kind: 'string', label: 'S' }, '')).toBe(
            true,
        );
        expect(
            isDefaultValue({ default: false, kind: 'boolean', label: 'B' }, false),
        ).toBe(true);
    });
});
