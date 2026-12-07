import type { ActionSpec, PropValue } from '@acusti/uikit-stage';
import { describe, expect, it } from 'vitest';

import type { Segment } from '../Highlighted.js';
import { highlight } from '../live/highlight.js';
import type { Control } from './controls.js';
import { registry } from './entries.js';
import { getCode, type RegistryEntry, sanitizeProps } from './registry.js';
import { tokenize } from './tokenize.js';

type Props = Readonly<Record<string, PropValue | undefined>>;

const dropdown = registry.get('Dropdown')!;
const datePicker = registry.get('DatePicker')!;
const inputText = registry.get('InputText')!;

// an action that prints a bare null, which Lezer tags a keyword
const ACTION: ActionSpec = {
    $action: [{ op: 'update', props: { value: null }, target: '$self' }],
};

// the classes compared with Lezer’s on the same characters: the ones
// tokenize emits, plus tok-className, which code.css colours but no printed
// code produces yet, so a printer that starts writing a `new` fails here
const CHECKED = new Set([
    'tok-bool',
    'tok-className',
    'tok-keyword',
    'tok-number',
    'tok-string',
    'tok-string2',
    'tok-typeName',
]);

// the classes Lezer gives printed code that tokenize leaves plain; a class
// on neither list fails the test until someone decides where it belongs
const PLAIN = new Set([
    'tok-definition',
    'tok-operator',
    'tok-propertyName',
    'tok-punctuation',
    'tok-variableName',
]);

/** each character’s checked classes, as one string per character */
function getClassMap(segments: ReadonlyArray<Segment>) {
    return segments.flatMap(([text, classes]) => {
        const checked = classes
            .split(' ')
            .filter((name) => CHECKED.has(name))
            .toSorted()
            .join(' ');
        return Array.from({ length: text.length }, () => checked);
    });
}

/** the runs where the two disagree, to read in a failure */
function getDifferences(code: string, expected: Array<string>, actual: Array<string>) {
    const differences: Array<string> = [];
    for (let index = 0; index < code.length; index++) {
        if (expected[index] === actual[index]) continue;
        let end = index;
        while (end < code.length && expected[end] !== actual[end]) end++;
        differences.push(
            `${JSON.stringify(code.slice(index, end))}: ${expected[index] || 'plain'} expected, ${actual[index] || 'plain'} given`,
        );
        index = end;
    }
    return differences;
}

const variants: Array<[name: string, entry: RegistryEntry, props: Props]> = [
    ...[...registry.values()].map((entry): [string, RegistryEntry, Props] => [
        entry.type,
        entry,
        entry.example,
    ]),
    [
        'InputText, both kinds of quote',
        inputText,
        { initialValue: "R&D, “quoted” and 'single'" },
    ],
    [
        'InputText, text that reads as code',
        inputText,
        { initialValue: 'return import from export default' },
    ],
    // escapes, which a string prints in script
    [
        'InputText, a line break',
        inputText,
        { initialValue: 'Line one\nLine two', multiLine: true },
    ],
    ['InputText, an escaped quote', inputText, { 'aria-label': 'It\'s "fine"' }],
    [
        'Dropdown, an ampersand and braces',
        dropdown,
        { items: [{ label: 'A & B', value: 'a&b' }], trigger: 'Pick {one}' },
    ],
    [
        'Dropdown, an action with a null',
        dropdown,
        { label: 'Ink', onSubmitItem: ACTION, openOnHover: true },
    ],
    // item text that reads as code: keywords, literals and a tag
    [
        'Dropdown, item text that reads as code',
        dropdown,
        {
            ...dropdown.example,
            items: [
                { label: 'return true', value: 'null' },
                { label: 'const <b> import', value: 'false' },
                { label: 'function default 42', value: 'x: 1' },
            ],
        },
    ],
    [
        'Dropdown, a button trigger with a pick',
        dropdown,
        { ...dropdown.example, isSearchable: false, value: '#ff0090' },
    ],
    [
        'Dropdown, a search field with a pick',
        dropdown,
        { ...dropdown.example, value: '#ffe600' },
    ],
    ['DatePicker, two months, no range', datePicker, { isRange: false, isTwoUp: true }],
];

// pieces a visitor might type, which the printer has to quote, escape or
// wrap in braces
const PIECES = [
    "'",
    '"',
    '\\',
    '\n',
    '\t',
    '\u2028',
    '{',
    '}',
    '<',
    '>',
    '&',
    ':',
    'return',
    'null',
    'true',
    'default',
    '<b>',
    '</li>',
    ' ',
    'ink',
];

/** a seeded generator, so a failing sweep repeats */
function createRandom(seed: number) {
    let state = seed;
    return () => {
        state = (state * 16_807) % 2_147_483_647;
        return state / 2_147_483_647;
    };
}

function getRandomValue(control: Control, random: () => number): PropValue | undefined {
    const pick = <Value>(values: ReadonlyArray<Value>) =>
        values[Math.floor(random() * values.length)];
    const text = () =>
        Array.from({ length: Math.floor(random() * 4) }, () => pick(PIECES)).join('');
    switch (control.kind) {
        case 'boolean':
            return random() < 0.5;
        case 'enum':
            return pick(control.options);
        case 'number':
            return pick([0, 1, -3, 0.5, 1e-7, 42]);
        case 'items':
            return Array.from({ length: Math.floor(random() * 3) }, () => ({
                label: text(),
                value: text(),
            }));
        case 'color':
        case 'css-length':
        case 'date':
            return undefined;
        default:
            return text();
    }
}

// a few hundred random settings of every entry’s controls, so a printer
// that grows a new construct is checked without anyone adding a variant
const random = createRandom(633);
const swept = [...registry.values()].flatMap((entry) =>
    Array.from({ length: 200 }, (): [RegistryEntry, Props] => {
        const props: Record<string, PropValue | undefined> = { ...entry.example };
        for (const [name, control] of Object.entries(entry.controls)) {
            if (random() < 0.5) props[name] = getRandomValue(control, random);
        }
        if (Object.hasOwn(entry.callbacks, 'onSubmitItem') && random() < 0.2) {
            props.onSubmitItem = ACTION;
        }
        return [entry, props];
    }),
);

function compare(entry: RegistryEntry, props: Props) {
    const code = getCode(entry, sanitizeProps(entry, props));
    const segments = tokenize(code);
    const lezer = highlight(code);
    return {
        actual: getClassMap(segments),
        classes: lezer.flatMap(([, classes]) => classes.split(' ').filter(Boolean)),
        code,
        differences: getDifferences(code, getClassMap(lezer), getClassMap(segments)),
        text: segments.map(([text]) => text).join(''),
    };
}

describe('tokenize', () => {
    it.each(variants)('colours %s as Lezer does', (_name, entry, props) => {
        const { actual, code, differences, text } = compare(entry, props);
        expect(text).toBe(code);
        expect(differences).toEqual([]);
        // and it colours something of each kind the code holds
        expect(actual).toContain('tok-keyword');
        expect(actual).toContain('tok-string');
        expect(actual).toContain('tok-typeName');
    });

    it('prints an escape and a bare null in the variants named for them', () => {
        const byName = new Map(variants.map(([name, ...rest]) => [name, rest] as const));
        for (const name of ['InputText, a line break', 'InputText, an escaped quote']) {
            const [entry, props] = byName.get(name)!;
            expect(compare(entry, props).actual, name).toContain('tok-string2');
        }
        const [entry, props] = byName.get('Dropdown, an action with a null')!;
        expect(tokenize(compare(entry, props).code)).toContainEqual([
            'null',
            'tok-keyword',
        ]);
    });

    it('meets no class from Lezer it hasn’t sorted as checked or plain', () => {
        const unsorted = new Set(
            [...variants.map(([, entry, props]) => [entry, props] as const), ...swept]
                .flatMap(([entry, props]) => compare(entry, props).classes)
                .filter((name) => !CHECKED.has(name) && !PLAIN.has(name)),
        );
        expect([...unsorted]).toEqual([]);
    });

    it('colours random settings of every entry as Lezer does', () => {
        const failures = swept.flatMap(([entry, props]) => {
            const { code, differences, text } = compare(entry, props);
            return text === code && differences.length === 0
                ? []
                : [{ code, differences, entry: entry.type }];
        });
        expect(failures.slice(0, 3)).toEqual([]);
    });

    it('leaves the text between tags plain, whatever it says', () => {
        const segments = tokenize('const a = (\n    <li>return true</li>\n);');
        expect(segments).toContainEqual(['>return true</', '']);
    });

    it('reads a type argument list as types, not a tag', () => {
        expect(tokenize('const [a, b] = useState<string>();')).toContainEqual([
            'string',
            'tok-typeName',
        ]);
    });
});
