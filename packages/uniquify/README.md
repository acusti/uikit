# @acusti/uniquify

[![Open on npmx.dev](https://npmx.dev/api/registry/badge/version/@acusti/uniquify)](https://npmx.dev/package/@acusti/uniquify)
[![minzip size](https://bundlebadge.acusti.ca/minzip/@acusti/uniquify)](https://bundlebadge.acusti.ca/package/@acusti/uniquify)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/dependencies/@acusti/uniquify)](https://npmx.dev/package/@acusti/uniquify)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/downloads-month/@acusti/uniquify)](https://npmx.dev/package/@acusti/uniquify)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/updated/@acusti/uniquify)](https://npmx.dev/package/@acusti/uniquify)

`uniquify` is a function that takes an array of items and a string and
returns a string that is unique amongst those items, appending a counter
(or incrementing an existing counter) if necessary. Much of the default
behavior is based on how the macOS file system handles filename conflicts
within a folder.

## Installation

```bash
npm install @acusti/uniquify
# or
yarn add @acusti/uniquify
```

## Quick Start

```ts
import uniquify from '@acusti/uniquify';

let items = ['bear', 'chickaree', 'coyote', 'marmot', 'pika'];

console.log(uniquify({ items, value: 'chipmunk' }));
//=> 'chipmunk'
console.log(uniquify({ items, value: 'bear' }));
//=> 'bear 2'

items = [...items, 'bear 2'];

console.log(uniquify({ items, value: 'bear' }));
//=> 'bear 3'
console.log(uniquify({ items, value: 'bear 2' }));
//=> 'bear 3'
```

### Key Options

- **`items`** (`Array<string> | Array<object>`, required): Existing values
  to avoid colliding with; pair object arrays with `propertyPath`.
- **`value`** (`string`, required): Candidate string to make unique among
  `items`.
- **`separator`** (`string`, default `' '`): String placed between the base
  value and its counter or suffix (e.g. `'-'` for URL slugs).
- **`suffix`** (`string`): Word appended after `separator` on a conflict
  before counting (e.g. `'copy'` → `'Name copy'`, `'Name copy 2'`).
- **`propertyPath`** (`Array<string>`): Nested key path to read when
  `items` contains objects instead of strings.
- **`caseSensitive`** (`boolean`, default `false`): Whether comparisons
  treat uppercase and lowercase letters as distinct.

## API Reference

### Payload Options

This is the type signature for the payload you pass to `uniquify`. Only
`items` and `value` are required:

```ts
type Payload = {
    items: Array<string> | Array<object>; // for Array<object>, pass propertyPath also
    value: string;
    // Options:
    caseSensitive?: boolean; // defaults to false
    forceSuffix?: boolean; // append suffix even if value is free; defaults to false
    identify1AsCounter?: boolean; // a trailing 1–99 is always a counter: “about-1” → “about-2”
    propertyPath?: Array<string>; // the path of the property to compare
    propertyPathAlternate?: Array<string>; // a second path, for items without the first
    separator?: string; // defaults to ' '
    suffix?: string; // appended (after separator) to a value that is taken
};
```

They can be used like so:

```ts
import uniquify from '@acusti/uniquify';

let routes = ['home', 'about', 'contact'];

console.log(
    uniquify({
        items: routes,
        separator: '-',
        value: 'about',
    }),
);
//=> 'about-2'

let files = [
    { file: { name: 'Ticket Receipt' } },
    { file: { name: 'Manifesto' } },
];

console.log(
    uniquify({
        items: files,
        propertyPath: ['file', 'name'],
        value: 'Ticket Receipt',
    }),
);
//=> 'Ticket Receipt 2'
console.log(
    uniquify({
        items: files,
        propertyPath: ['file', 'name'],
        value: 'ticket receipt',
    }),
);
//=> 'ticket receipt 2'
console.log(
    uniquify({
        caseSensitive: true,
        items: files,
        propertyPath: ['file', 'name'],
        value: 'ticket receipt',
    }),
);
//=> 'ticket receipt'
console.log(
    uniquify({
        items: files,
        propertyPath: ['file', 'name'],
        suffix: 'copy',
        value: 'Ticket Receipt',
    }),
);
//=> 'Ticket Receipt copy'
console.log(
    uniquify({
        items: files,
        propertyPath: ['file', 'name'],
        suffix: 'copy',
        value: 'Ticket Receipt 2',
    }),
);
//=> 'Ticket Receipt 2' (it isn’t taken)
console.log(
    uniquify({
        forceSuffix: true, // <= changed
        items: files,
        propertyPath: ['file', 'name'],
        suffix: 'copy',
        value: 'Ticket Receipt 2',
    }),
);
//=> 'Ticket Receipt 2 copy'

files = [...files, { file: { name: 'Ticket Receipt copy' } }];

console.log(
    uniquify({
        items: files,
        propertyPath: ['file', 'name'],
        suffix: 'copy',
        value: 'Ticket Receipt',
    }),
);
//=> 'Ticket Receipt copy 2'
```

A value that already ends in the suffix, with or without a counter after
it, doesn’t get it again: with “Ticket Receipt copy” taken, “Ticket Receipt
copy” gives “Ticket Receipt copy 2”. A taken value that ends in a number
gets the suffix after the number: with “Ticket Receipt 2” taken, it gives
“Ticket Receipt 2 copy”.
