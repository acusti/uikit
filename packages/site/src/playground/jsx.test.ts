import { describe, expect, it } from 'vitest';

import { printElement, printModule, printString, printValue } from './jsx.js';

describe('printString', () => {
    it('quotes with single quotes and escapes what a literal can’t hold', () => {
        expect(printString('plain')).toBe(`'plain'`);
        expect(printString(`it’s 'quoted'`)).toBe(`"it’s 'quoted'"`);
        expect(printString(`say "hi" it's`)).toBe(String.raw`'say "hi" it\'s'`);
        expect(printString('a\\b')).toBe(String.raw`'a\\b'`);
        expect(printString('line\nbreak\ttab')).toBe(String.raw`'line\nbreak\ttab'`);
        expect(printString('\u2028')).toBe(String.raw`'\u2028'`);
    });
});

describe('printValue', () => {
    it('prints scalars', () => {
        expect(printValue(null)).toBe('null');
        expect(printValue(true)).toBe('true');
        expect(printValue(-1.5)).toBe('-1.5');
        expect(printValue(-0)).toBe('0');
        expect(printValue(1e21)).toBe('1e+21');
    });

    it('prints short arrays and objects on one line, with bare keys where it can', () => {
        expect(printValue([])).toBe('[]');
        expect(printValue({})).toBe('{}');
        expect(printValue([1, 'two', false])).toBe(`[1, 'two', false]`);
        expect(printValue({ 'data-x': 1, label: 'A', value: 'a' })).toBe(
            `{ 'data-x': 1, label: 'A', value: 'a' }`,
        );
    });

    it('breaks a value that doesn’t fit into one entry per line, with trailing commas', () => {
        const items = ['Cyan', 'Magenta', 'Yellow', 'Key'].map((label) => ({
            label,
            value: label.toLowerCase(),
        }));
        expect(printValue(items)).toBe(
            [
                '[',
                `    { label: 'Cyan', value: 'cyan' },`,
                `    { label: 'Magenta', value: 'magenta' },`,
                `    { label: 'Yellow', value: 'yellow' },`,
                `    { label: 'Key', value: 'key' },`,
                ']',
            ].join('\n'),
        );
    });

    it('keeps a __proto__ key an own property', () => {
        expect(printValue(JSON.parse('{"__proto__": 1}') as never)).toBe(
            `{ ['__proto__']: 1 }`,
        );
    });

    it('breaks nested values only as far as they need', () => {
        expect(printValue({ list: [1, 2, 3], name: 'x'.repeat(30) }, '', 40)).toBe(
            ['{', '    list: [1, 2, 3],', `    name: '${'x'.repeat(30)}',`, '}'].join(
                '\n',
            ),
        );
    });
});

describe('printElement', () => {
    it('self-closes an element with no children', () => {
        expect(printElement({ name: 'Input' })).toBe('<Input />');
    });

    it('prints each kind of prop as idiomatic JSX', () => {
        expect(
            printElement({
                name: 'X',
                props: [
                    ['isOn', true],
                    ['isOff', false],
                    ['label', 'I'],
                    ['count', 3],
                    ['empty', null],
                    ['items', ['a']],
                    ['style', { top: 0 }],
                ],
            }),
        ).toBe(
            `<X isOn isOff={false} label="I" count={3} empty={null} items={['a']} style={{ top: 0 }} />`,
        );
    });

    it('puts one prop per line when the tag doesn’t fit on one', () => {
        expect(
            printElement({
                name: 'Dropdown',
                props: [
                    ['isSearchable', true],
                    ['label', 'Ink'],
                    ['placeholder', 'Search the inks of the four-colour process…'],
                ],
            }),
        ).toBe(
            [
                '<Dropdown',
                '    isSearchable',
                '    label="Ink"',
                '    placeholder="Search the inks of the four-colour process…"',
                '/>',
            ].join('\n'),
        );
    });

    it('uses an expression for a string an attribute string can’t hold', () => {
        expect(printElement({ name: 'X', props: [['title', 'say "hi"']] })).toBe(
            `<X title={'say "hi"'} />`,
        );
        expect(printElement({ name: 'X', props: [['title', 'a\nb']] })).toBe(
            String.raw`<X title={'a\nb'} />`,
        );
    });

    it('keeps one short text child on the tag’s line', () => {
        expect(printElement({ children: ['Cyan'], name: 'li' })).toBe('<li>Cyan</li>');
    });

    it('wraps text JSX can’t hold in an expression', () => {
        expect(printElement({ children: ['a < b {c}'], name: 'p' })).toBe(
            `<p>{'a < b {c}'}</p>`,
        );
        expect(printElement({ children: [' padded '], name: 'p' })).toBe(
            `<p>{' padded '}</p>`,
        );
    });

    it('indents nested children', () => {
        expect(
            printElement({
                children: [
                    { children: ['A'], name: 'li', props: [['data-ukt-value', 'a']] },
                    { children: ['B'], name: 'li' },
                ],
                name: 'ul',
            }),
        ).toBe(
            ['<ul>', '    <li data-ukt-value="a">A</li>', '    <li>B</li>', '</ul>'].join(
                '\n',
            ),
        );
    });
});

describe('printModule', () => {
    it('returns a short element on the return line', () => {
        expect(
            printModule({ name: 'InputText', props: [['initialValue', 'Hi']] }, [
                {
                    exportName: 'default',
                    localName: 'InputText',
                    source: '@acusti/input-text',
                },
            ]),
        ).toBe(
            [
                `import InputText from '@acusti/input-text';`,
                '',
                'export default function Example() {',
                '    return <InputText initialValue="Hi" />;',
                '}',
                '',
            ].join('\n'),
        );
    });

    it('wraps a long element in parentheses, and imports named exports', () => {
        const code = printModule(
            {
                name: 'DatePicker',
                props: [
                    ['defaultDateStart', '2027-03-12T12:00:00.000Z'],
                    ['defaultDateEnd', '2027-03-19T12:00:00.000Z'],
                ],
            },
            [
                {
                    exportName: 'DatePicker',
                    localName: 'DatePicker',
                    source: '@acusti/date-picker',
                },
            ],
        );
        expect(code).toBe(
            [
                `import { DatePicker } from '@acusti/date-picker';`,
                '',
                'export default function Example() {',
                '    return (',
                '        <DatePicker',
                '            defaultDateStart="2027-03-12T12:00:00.000Z"',
                '            defaultDateEnd="2027-03-19T12:00:00.000Z"',
                '        />',
                '    );',
                '}',
                '',
            ].join('\n'),
        );
    });

    it('renames an import when the local name differs', () => {
        expect(
            printModule({ name: 'Picker' }, [
                {
                    exportName: 'DatePicker',
                    localName: 'Picker',
                    source: '@acusti/date-picker',
                },
            ]),
        ).toContain(`import { DatePicker as Picker } from '@acusti/date-picker';`);
    });
});
