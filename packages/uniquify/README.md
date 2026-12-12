# @acusti/uniquify

[![Open on npmx.dev](https://npmx.dev/api/registry/badge/version/@acusti/uniquify)](https://npmx.dev/package/@acusti/uniquify)
[![minzip size](https://bundlebadge.acusti.ca/minzip/@acusti/uniquify)](https://bundlebadge.acusti.ca/package/@acusti/uniquify)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/dependencies/@acusti/uniquify)](https://npmx.dev/package/@acusti/uniquify)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/downloads-month/@acusti/uniquify)](https://npmx.dev/package/@acusti/uniquify)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/updated/@acusti/uniquify)](https://npmx.dev/package/@acusti/uniquify)

`uniquify` returns a version of a name that doesn’t collide with any of the
names you already have, appending a counter (`'bear 2'`) or incrementing
the one that’s there (`'bear 3'`). Use it for new file names, URL slugs and
copies of layers or documents. Its defaults follow how macOS names a file
that conflicts with another in the same folder.

## Installation

```bash
npm install @acusti/uniquify
```

## Quick Start

```ts
import uniquify from '@acusti/uniquify';

let items = ['bear', 'chickaree', 'coyote', 'marmot', 'pika'];

uniquify({ items, value: 'chipmunk' }); // 'chipmunk'
uniquify({ items, value: 'bear' }); // 'bear 2'

items = [...items, 'bear 2'];

uniquify({ items, value: 'bear' }); // 'bear 3'
uniquify({ items, value: 'bear 2' }); // 'bear 3'
```

### Key Options

- **`items`** (`ReadonlyArray<string>` or array of objects, required): The
  existing values to avoid; for objects, also pass `propertyPath`.
- **`value`** (`string`, required): The name to make unique.
- **`separator`** (`string`, default `' '`): Goes between the name and its
  counter or suffix, e.g. `'-'` for URL slugs.
- **`suffix`** (`string`): A word to add before counting, e.g. `'copy'`
  gives `'Name copy'`, then `'Name copy 2'`.
- **`propertyPath`** (`Array<string>`): The path to the name inside each
  object in `items`.
- **`caseSensitive`** (`boolean`, default `false`): Treat `'Bear'` and
  `'bear'` as different names.

## Usage

### When a trailing number is a counter

A number at the end of `value` is only taken as a counter when it’s between
2 and 99 and another item has the same name with no number or a different
counter. Otherwise the number is part of the name, and the counter goes
after it:

```ts
import uniquify from '@acusti/uniquify';

uniquify({ items: ['Model 3'], value: 'Model 3' }); // 'Model 3 2'
uniquify({ items: ['Model', 'Model 3'], value: 'Model 3' }); // 'Model 4'
uniquify({ items: ['bear 100'], value: 'bear 100' }); // 'bear 100 2'
```

Pass `identify1AsCounter: true` to treat any trailing 1 to 99 in `value` as
a counter without looking for siblings, so `'about-1'` becomes `'about-2'`.

### Objects and suffixes

```ts
import uniquify from '@acusti/uniquify';

const files = [
    { file: { name: 'Ticket Receipt' } },
    { file: { name: 'Ticket Receipt copy' } },
];

uniquify({
    items: files,
    propertyPath: ['file', 'name'],
    value: 'Ticket Receipt',
});
// 'Ticket Receipt 2'

uniquify({
    items: files,
    propertyPath: ['file', 'name'],
    suffix: 'copy',
    value: 'Ticket Receipt',
});
// 'Ticket Receipt copy 2'
```

With a `suffix`, a value that’s free comes back unchanged unless you also
pass `forceSuffix: true`. A value that already ends in the suffix, with or
without a counter, doesn’t get it twice. A taken value that ends in a
number gets the suffix after the number: with `'Ticket Receipt 2'` taken,
`'Ticket Receipt 2'` gives `'Ticket Receipt 2 copy'`.

## API Reference

### uniquify

```ts
function uniquify(payload: {
    items:
        | ReadonlyArray<Record<string, unknown> | null | undefined>
        | ReadonlyArray<string | null | undefined>;
    value: string;
    caseSensitive?: boolean;
    forceSuffix?: boolean;
    identify1AsCounter?: boolean;
    propertyPath?: ReadonlyArray<string>;
    propertyPathAlternate?: ReadonlyArray<string>;
    separator?: string;
    suffix?: string;
}): string;
```

The default export. It takes one options object and returns `value`
unchanged if nothing in `items` matches it, or else the first free variant.

- `items`: strings, or objects to read with `propertyPath`. `null`,
  `undefined` and items whose path doesn’t lead to a string are skipped.
  Object items must be plain records; for an array of an interface type,
  map it to the names first.
- `value`: the name to make unique.
- `caseSensitive`: compare names with case. Default `false`.
- `forceSuffix`: add `suffix` even when `value` is free. Does nothing
  without `suffix`. Default `false`.
- `identify1AsCounter`: treat a trailing 1 to 99 in `value` as a counter
  without checking for siblings. Default `false`.
- `propertyPath`: the path to each object’s name.
- `propertyPathAlternate`: a second path, read for items that have nothing
  at `propertyPath`.
- `separator`: placed before a counter or suffix. Default `' '`.
- `suffix`: added after `separator` when `value` is taken, before any
  counter.

### escapeRegExp

```ts
function escapeRegExp(str: string): string;
```

A named export that escapes the RegExp special characters in `str`, so it
can be matched literally: `escapeRegExp('a.b')` returns `'a\\.b'`.
