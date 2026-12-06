import { describe, expect, it } from 'vitest';

import uniquify, { escapeRegExp } from './uniquify.js';

describe('uniquify', () => {
    const baseItems = ['bear', 'chickaree', 'coyote', 'marmot', 'pika'];
    const baseItemObjects = [{ slug: 'home' }, { slug: 'about' }];

    it('creates a unique string that starts numbering at 2 separated by ‘-’', () => {
        expect(
            uniquify({
                items: baseItems,
                value: 'bear',
            }),
        ).toBe('bear 2');

        expect(
            uniquify({
                items: baseItems.concat('coyote 2'),
                value: 'coyote',
            }),
        ).toBe('coyote 3');

        expect(
            uniquify({
                items: baseItems
                    .slice(0, 1)
                    .concat(baseItems.slice(2))
                    .concat('chickaree 2'),
                value: 'chickaree',
            }),
        ).toBe('chickaree');

        expect(
            uniquify({
                items: baseItems.concat('marmot-2'),
                value: 'marmot',
            }),
        ).toBe('marmot 2');

        expect(
            uniquify({
                items: baseItems.concat('bear 2', 'bear 2 14'),
                value: 'bear 2',
            }),
        ).toBe('bear 3');

        expect(
            uniquify({
                items: baseItems.concat('chickaree 2 2', 'chickaree 2 13'),
                value: 'chickaree 2 13',
            }),
        ).toBe('chickaree 2 14');

        expect(
            uniquify({
                items: baseItems.concat('chickaree 2 2', 'chickaree 2 13'),
                value: 'chickaree 2 12',
            }),
        ).toBe('chickaree 2 12');
    });

    it('handles arrays of objects as items when passed a propertyPath', () => {
        expect(
            uniquify({
                items: baseItemObjects,
                propertyPath: ['slug'],
                separator: '-',
                value: 'about',
            }),
        ).toBe('about-2');

        expect(
            uniquify({
                items: baseItemObjects.concat({ slug: 'about-2' }),
                propertyPath: ['slug'],
                separator: '-',
                value: 'about',
            }),
        ).toBe('about-3');

        const nestedItems = [
            {
                content: { name: 'I ❤️ the Smell of Napalm in the Morning 2' },
                id: '04a1',
            },
            {
                content: { name: 'Hardcore History' },
                id: '17e1',
            },
            {
                content: { name: 'I ❤️ the Smell of Napalm in the Morning' },
                id: 'b883',
            },
        ];

        expect(
            uniquify({
                items: nestedItems,
                propertyPath: ['content', 'name'],
                value: 'I ❤️ the Smell of Napalm in the Morning',
            }),
        ).toBe('I ❤️ the Smell of Napalm in the Morning 3');

        // If using baseItemObjects, there will be no matching item
        expect(
            uniquify({
                items: baseItemObjects,
                propertyPath: ['content', 'name'],
                value: 'I ❤️ the Smell of Napalm in the Morning',
            }),
        ).toBe('I ❤️ the Smell of Napalm in the Morning');
    });

    describe('logic to determine if number at end of string is counter or content', () => {
        it('assumes any number with more than two digits is content', () => {
            const name = 'keeping-it-real-since-1949';
            expect(
                uniquify({
                    items: baseItems.concat(name),
                    separator: '-',
                    value: name,
                }),
            ).toBe('keeping-it-real-since-1949-2');

            const slug = 'the-highest-percent-is-100';
            expect(
                uniquify({
                    items: baseItemObjects.concat({ slug }),
                    propertyPath: ['slug'],
                    separator: '-',
                    value: slug,
                }),
            ).toBe('the-highest-percent-is-100-2');
        });

        it('checks any number less than 100 for another counter based on same stem', () => {
            const slug = 'but-this-one-goes-to-11';

            expect(
                uniquify({
                    items: baseItemObjects.concat({ slug }),
                    propertyPath: ['slug'],
                    separator: '-',
                    value: slug,
                }),
            ).toBe('but-this-one-goes-to-11-2');

            expect(
                uniquify({
                    items: baseItemObjects.concat(
                        { slug },
                        { slug: 'but-this-one-goes-to-2' },
                    ),
                    propertyPath: ['slug'],
                    separator: '-',
                    value: slug,
                }),
            ).toBe('but-this-one-goes-to-12');

            const name = 'testing the limits 99';

            expect(
                uniquify({
                    items: baseItems.concat(name, 'testing the limits'),
                    value: name,
                }),
            ).toBe('testing the limits 100');

            expect(
                uniquify({
                    items: baseItems.concat(name, 'testing the limits 2'),
                    value: name,
                }),
            ).toBe('testing the limits 100');

            expect(
                uniquify({
                    items: baseItems.concat(name, 'testing the limits 98'),
                    value: name,
                }),
            ).toBe('testing the limits 100');

            // Check should ignore 1 as a counter
            expect(
                uniquify({
                    items: baseItems.concat(name, 'testing the limits 1'),
                    value: name,
                }),
            ).toBe('testing the limits 99 2');
        });

        it('doesn’t count the value itself as a sibling, whatever its case', () => {
            // with no sibling counter, the trailing number is content
            expect(uniquify({ items: ['Section 42'], value: 'Section 42' })).toBe(
                'Section 42 2',
            );
            expect(
                uniquify({
                    items: baseItemObjects.concat({ slug: 'But-This-One-Goes-To-11' }),
                    propertyPath: ['slug'],
                    separator: '-',
                    value: 'But-This-One-Goes-To-11',
                }),
            ).toBe('But-This-One-Goes-To-11-2');
            expect(
                uniquify({
                    caseSensitive: true,
                    items: ['Section 42'],
                    value: 'Section 42',
                }),
            ).toBe('Section 42 2');
            // a value differing only in case is the same value unless caseSensitive
            expect(uniquify({ items: ['section 42'], value: 'Section 42' })).toBe(
                'Section 42 2',
            );
            // with a sibling counter, it is still a counter
            expect(
                uniquify({ items: ['Section 42', 'Section 2'], value: 'Section 42' }),
            ).toBe('Section 43');
            expect(
                uniquify({
                    caseSensitive: true,
                    items: ['Section 42', 'Section 2'],
                    value: 'Section 42',
                }),
            ).toBe('Section 43');
            // an auto-numbered name whose lower siblings are gone keeps its number
            expect(uniquify({ items: ['Frame 3'], value: 'Frame 3' })).toBe('Frame 3 2');
            expect(uniquify({ items: ['Frame', 'Frame 3'], value: 'Frame 3' })).toBe(
                'Frame 4',
            );
            // a sibling that differs only in case is one unless caseSensitive
            expect(
                uniquify({ items: ['Section 42', 'section 2'], value: 'Section 42' }),
            ).toBe('Section 43');
            expect(
                uniquify({
                    caseSensitive: true,
                    items: ['Section 42', 'section 2'],
                    value: 'Section 42',
                }),
            ).toBe('Section 42 2');
            // with a suffix, a number right after it is still a counter
            expect(
                uniquify({
                    items: ['Section', 'Section copy 2'],
                    suffix: 'copy',
                    value: 'Section copy 2',
                }),
            ).toBe('Section copy 3');
            expect(
                uniquify({
                    items: ['Section copy 42'],
                    suffix: 'copy',
                    value: 'Section copy 42',
                }),
            ).toBe('Section copy 43');
        });

        it('disregards 1 when determining if number at end of string is counter or content', () => {
            const slugBase = 'things-that-are-divisible-by';

            expect(
                uniquify({
                    items: baseItemObjects.concat(
                        { slug: `${slugBase}-2` },
                        { slug: `${slugBase}-7` },
                    ),
                    propertyPath: ['slug'],
                    separator: '-',
                    value: `${slugBase}-7`,
                }),
            ).toBe('things-that-are-divisible-by-8');

            expect(
                uniquify({
                    items: baseItemObjects.concat(
                        { slug: `${slugBase}-1` },
                        { slug: `${slugBase}-7` },
                    ),
                    propertyPath: ['slug'],
                    separator: '-',
                    value: `${slugBase}-7`,
                }),
            ).toBe('things-that-are-divisible-by-7-2');
        });
    });

    describe('counting past 99', () => {
        // the stem, then the stem with each counter from first (default 2) to last
        const numbered = (stem: string, last: number, separator = ' ', first = 2) => [
            stem,
            ...Array.from(
                { length: last - first + 1 },
                (_, index) => `${stem}${separator}${index + first}`,
            ),
        ];

        it('keeps counting with three or more digits', () => {
            expect(uniquify({ items: numbered('Dropdown', 99), value: 'Dropdown' })).toBe(
                'Dropdown 100',
            );
            expect(
                uniquify({ items: numbered('Dropdown', 100), value: 'Dropdown' }),
            ).toBe('Dropdown 101');
            expect(
                uniquify({ items: numbered('Dropdown', 1000), value: 'Dropdown' }),
            ).toBe('Dropdown 1001');
        });

        it('keeps counting from an existing counter', () => {
            expect(
                uniquify({ items: numbered('Dropdown', 100), value: 'Dropdown 98' }),
            ).toBe('Dropdown 101');
        });

        it('keeps counting after a number it takes as content', () => {
            expect(
                uniquify({
                    items: numbered('goes-to-11', 100, '-'),
                    separator: '-',
                    value: 'goes-to-11',
                }),
            ).toBe('goes-to-11-101');
        });

        // a counter it returned is content when passed back in, so this flips
        // if that heuristic ever changes
        it('takes a counter past 99 in the value passed in as content', () => {
            expect(
                uniquify({ items: numbered('Dropdown', 150), value: 'Dropdown 150' }),
            ).toBe('Dropdown 150 2');
        });

        it('keeps counting with a custom separator, a suffix or counters from 1', () => {
            expect(
                uniquify({
                    items: numbered('slug', 120, '-'),
                    separator: '-',
                    value: 'slug',
                }),
            ).toBe('slug-121');
            expect(
                uniquify({
                    items: ['a', ...numbered('a copy', 100)],
                    suffix: 'copy',
                    value: 'a',
                }),
            ).toBe('a copy 101');
            expect(
                uniquify({
                    identify1AsCounter: true,
                    items: numbered('about', 100, '-', 1).slice(1),
                    separator: '-',
                    value: 'about-1',
                }),
            ).toBe('about-101');
        });
    });

    it('handles a custom separator string of any length', () => {
        expect(
            uniquify({
                items: baseItemObjects.concat({ slug: 'about-2' }),
                propertyPath: ['slug'],
                separator: '-',
                value: 'about',
            }),
        ).toBe('about-3');

        expect(
            uniquify({
                items: baseItemObjects.concat({ slug: 'about-2' }),
                propertyPath: ['slug'],
                separator: '_',
                value: 'about',
            }),
        ).toBe('about_2');

        expect(
            uniquify({
                items: baseItemObjects.concat({ slug: 'about_2' }),
                propertyPath: ['slug'],
                separator: '_',
                value: 'about',
            }),
        ).toBe('about_3');

        const separator = ' 🌮—🥑asdœ__–¢™º•ø¨∆as_____dbnm______ds®†ª™¢•b√awekj#Bfsªç∆å';
        expect(
            uniquify({
                items: baseItemObjects.concat({ slug: `about${separator}2` }),
                propertyPath: ['slug'],
                separator,
                value: 'about',
            }),
        ).toBe(`about${separator}3`);
    });

    it('treats the separator as plain text, whatever characters it has', () => {
        for (const separator of [
            '+',
            '*',
            '?',
            '(',
            ')',
            '[',
            '|',
            '.',
            '^',
            '$',
            '\\',
            ' | ',
        ]) {
            expect(uniquify({ items: ['a'], separator, value: 'a' })).toBe(
                `a${separator}2`,
            );
            expect(
                uniquify({ items: ['a', `a${separator}2`], separator, value: 'a' }),
            ).toBe(`a${separator}3`);
            expect(
                uniquify({
                    items: ['a', `a${separator}2`],
                    separator,
                    value: `a${separator}2`,
                }),
            ).toBe(`a${separator}3`);
            // a character the separator would match as a pattern isn’t a separator
            expect(uniquify({ items: ['aX2'], separator, value: 'aX2' })).toBe(
                `aX2${separator}2`,
            );
            // and with a suffix
            expect(
                uniquify({
                    items: ['a', `a${separator}copy`],
                    separator,
                    suffix: 'copy',
                    value: 'a',
                }),
            ).toBe(`a${separator}copy${separator}2`);
        }
    });

    it('appends a suffix with $ in it or in the separator literally', () => {
        expect(
            uniquify({
                items: ['a', 'a $&copy'],
                suffix: '$&copy',
                value: 'a',
            }),
        ).toBe('a $&copy 2');
        expect(
            uniquify({
                items: ['a$$2', 'a$$2$$copy'],
                separator: '$$',
                suffix: 'copy',
                value: 'a$$2',
            }),
        ).toBe('a$$2$$copy$$2');
    });

    it('handles a custom property path along with an alternate property path', () => {
        const items = [
            {
                content: { name: 'I ❤️ the Smell of Napalm in the Morning 2' },
                id: '04a1',
            },
            {
                content: { name: 'Hardcore History' },
                id: '17e1',
            },
            {
                id: 'b883',
                title: 'I ❤️ the Smell of Napalm in the Morning',
            },
        ];

        expect(
            uniquify({
                items,
                propertyPath: ['content', 'name'],
                propertyPathAlternate: ['title'],
                value: 'I ❤️ the Smell of Napalm in the Morning',
            }),
        ).toBe('I ❤️ the Smell of Napalm in the Morning 3');
    });

    it('takes a number right after the suffix as a counter', () => {
        // the shape uniquify returns, even when no other item shares the name
        expect(
            uniquify({
                items: ['section', 'section copy 2'],
                suffix: 'copy',
                value: 'section copy 2',
            }),
        ).toBe('section copy 3');
        expect(
            uniquify({
                items: ['section copy 42'],
                suffix: 'copy',
                value: 'section copy 42',
            }),
        ).toBe('section copy 43');
        // including one past 99, which uniquify returns once “copy 99” is taken
        expect(
            uniquify({
                items: ['section copy 100', 'section copy 101'],
                suffix: 'copy',
                value: 'section copy 100',
            }),
        ).toBe('section copy 102');
        // but a number too long to count on safely is content (counting on
        // from it would round: “…993” would give “…992”). Only one item, so
        // a regression fails this rather than hanging the loop.
        expect(
            uniquify({
                items: ['a copy 9007199254740993'],
                suffix: 'copy',
                value: 'a copy 9007199254740993',
            }),
        ).toBe('a copy 9007199254740993 copy');
        expect(
            uniquify({
                items: ['a copy 999999999999999'],
                suffix: 'copy',
                value: 'a copy 999999999999999',
            }),
        ).toBe('a copy 1000000000000000');
        // a suffix that looks like a counter is still the suffix
        expect(uniquify({ items: ['X', 'X 2'], suffix: '2', value: 'X' })).toBe('X 2 2');
    });

    it('handles adding a suffix before applying counter', () => {
        expect(
            uniquify({
                items: baseItems,
                suffix: 'copy',
                value: 'marmot',
            }),
        ).toBe('marmot copy');

        expect(
            uniquify({
                items: baseItems.concat('marmot copy'),
                suffix: 'copy',
                value: 'marmot copy',
            }),
        ).toBe('marmot copy 2');

        expect(
            uniquify({
                items: ['marmot', 'marmot copy'],
                suffix: 'copy',
                value: 'marmot',
            }),
        ).toBe('marmot copy 2');

        // a number at the end of the value is kept, with the suffix after it
        expect(
            uniquify({
                items: ['Ticket Receipt 2'],
                suffix: 'copy',
                value: 'Ticket Receipt 2',
            }),
        ).toBe('Ticket Receipt 2 copy');
        expect(
            uniquify({
                items: ['Ticket Receipt', 'Ticket Receipt 2', 'Ticket Receipt 2 copy'],
                suffix: 'copy',
                value: 'Ticket Receipt 2',
            }),
        ).toBe('Ticket Receipt 2 copy 2');
        // with identify1AsCounter too
        expect(
            uniquify({
                identify1AsCounter: true,
                items: ['about', 'about-1'],
                separator: '-',
                suffix: 'copy',
                value: 'about-1',
            }),
        ).toBe('about-1-copy');

        // Defaults to being case insensitive
        expect(
            uniquify({
                items: baseItems.concat('marmot Copy', 'marmot Copy 2', 'marmot copy 3'),
                suffix: 'copy',
                value: 'marmot',
            }),
        ).toBe('marmot copy 4');

        // Respects caseSensitive: true
        expect(
            uniquify({
                caseSensitive: true,
                items: baseItems.concat('marmot Copy', 'marmot Copy 2', 'marmot copy 3'),
                suffix: 'copy',
                value: 'marmot',
            }),
        ).toBe('marmot copy');

        expect(
            uniquify({
                items: baseItems.concat('copy me'),
                suffix: 'copy',
                value: 'copy me',
            }),
        ).toBe('copy me copy');
    });

    it('returns a free value as is, unless forceSuffix is true', () => {
        expect(
            uniquify({
                items: baseItemObjects,
                propertyPath: ['slug'],
                suffix: 'copy',
                value: 'contact',
            }),
        ).toBe('contact');
        expect(
            uniquify({
                items: ['Ticket Receipt'],
                suffix: 'copy',
                value: 'Ticket Receipt 2',
            }),
        ).toBe('Ticket Receipt 2');

        expect(
            uniquify({
                forceSuffix: true,
                items: baseItemObjects,
                propertyPath: ['slug'],
                suffix: 'copy',
                value: 'contact',
            }),
        ).toBe('contact copy');
        expect(
            uniquify({
                forceSuffix: true,
                items: [],
                suffix: 'copy',
                value: 'Ticket Receipt 2',
            }),
        ).toBe('Ticket Receipt 2 copy');
        // a value that already ends in the suffix isn’t given it twice
        expect(
            uniquify({
                forceSuffix: true,
                items: [],
                suffix: 'copy',
                value: 'contact copy',
            }),
        ).toBe('contact copy');

        expect(
            uniquify({
                forceSuffix: false,
                items: baseItemObjects,
                propertyPath: ['slug'],
                suffix: 'copy',
                value: 'about',
            }),
        ).toBe('about copy');
    });

    it('handles option to make it identify counters that begin at 1', () => {
        expect(
            uniquify({
                identify1AsCounter: true,
                items: baseItemObjects
                    .slice(0, 1)
                    .concat(baseItemObjects.slice(2))
                    .concat({ slug: 'about-1' }),
                propertyPath: ['slug'],
                separator: '-',
                value: 'about-1',
            }),
        ).toBe('about-2');
    });

    it('handles empty string as any other value', () => {
        expect(
            uniquify({
                items: baseItems,
                value: '',
            }),
        ).toBe('');

        expect(
            uniquify({
                items: baseItems.concat(''),
                value: '',
            }),
        ).toBe(' 2');
    });

    it('handles sibling lists with null or undefined values', () => {
        expect(
            uniquify({
                items: [baseItems[0], null, baseItems[1], baseItems[2]],
                value: 'chickaree',
            }),
        ).toBe('chickaree 2');

        expect(
            uniquify({
                items: [undefined, baseItemObjects[0], baseItemObjects[1]],
                propertyPath: ['slug'],
                separator: '-',
                value: 'about',
            }),
        ).toBe('about-2');
    });

    describe('locale-friendly case sensitivity options', () => {
        it('defaults to case insensitive, overrideable via props', () => {
            expect(
                uniquify({
                    items: baseItemObjects,
                    propertyPath: ['slug'],
                    value: 'Home',
                }),
            ).toBe('Home 2');

            expect(
                uniquify({
                    caseSensitive: true,
                    items: baseItemObjects,
                    propertyPath: ['slug'],
                    value: 'Home',
                }),
            ).toBe('Home');
        });

        it('handles non-english locales for case insensitive checks', () => {
            const name = 'État «œil»';

            expect(
                uniquify({
                    items: baseItems.concat(name),
                    value: 'état «Œil»',
                }),
            ).toBe('état «Œil» 2');

            expect(
                uniquify({
                    caseSensitive: true,
                    items: baseItems.concat(name),
                    value: 'état «Œil»',
                }),
            ).toBe('état «Œil»');
        });
    });

    describe('ReadonlyArray support', () => {
        it('accepts ReadonlyArray for items parameter', () => {
            const readonlyItems: ReadonlyArray<string> = ['bear', 'chickaree', 'coyote'];
            expect(
                uniquify({
                    items: readonlyItems,
                    value: 'bear',
                }),
            ).toBe('bear 2');
        });

        it('accepts ReadonlyArray for propertyPath parameter', () => {
            const readonlyPath: ReadonlyArray<string> = ['slug'];
            const items = [{ slug: 'home' }, { slug: 'about' }];
            expect(
                uniquify({
                    items,
                    propertyPath: readonlyPath,
                    separator: '-',
                    value: 'about',
                }),
            ).toBe('about-2');
        });

        it('accepts ReadonlyArray for both items and propertyPath', () => {
            const readonlyItems: ReadonlyArray<{ slug: string }> = [
                { slug: 'home' },
                { slug: 'about' },
            ];
            const readonlyPath: ReadonlyArray<string> = ['slug'];
            expect(
                uniquify({
                    items: readonlyItems,
                    propertyPath: readonlyPath,
                    separator: '-',
                    value: 'home',
                }),
            ).toBe('home-2');
        });
    });

    describe('escapeRegExp', () => {
        const escaped = '\\^\\$\\.\\*\\+\\?\\(\\)\\[\\]\\{\\}\\|\\\\';
        const unescaped = '^$.*+?()[]{}|\\';

        it('escapes characters for use in a RegExp', () => {
            expect(escapeRegExp(unescaped + unescaped)).toBe(escaped + escaped);
        });

        it('returns the string it received if there is nothing to escape', () => {
            expect(escapeRegExp('abc')).toBe('abc');
        });
    });
});
