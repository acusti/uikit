# @acusti/matchmaking

[![Open on npmx.dev](https://npmx.dev/api/registry/badge/version/@acusti/matchmaking)](https://npmx.dev/package/@acusti/matchmaking)
[![minzip size](https://bundlebadge.acusti.ca/minzip/@acusti/matchmaking)](https://bundlebadge.acusti.ca/package/@acusti/matchmaking)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/dependencies/@acusti/matchmaking)](https://npmx.dev/package/@acusti/matchmaking)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/downloads-month/@acusti/matchmaking)](https://npmx.dev/package/@acusti/matchmaking)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/updated/@acusti/matchmaking)](https://npmx.dev/package/@acusti/matchmaking)

`@acusti/matchmaking` ranks a list of strings by how closely each one
matches a search text, so a partial word or a typo still finds the right
item. It’s made for the short lists of a UI: autocomplete, a command
palette, or a picker of CSS values, where a typed number finds the nearest
value (`'15'` finds `'18px'`).

It takes an array of strings only; to search objects, match their names and
map the results back (see [Matching objects](#matching-objects)). For
full-text search across documents or several weighted fields, a search
library such as Fuse.js or a search index fits better.

## Installation

```bash
npm install @acusti/matchmaking
```

## Quick Start

```ts
import { getBestMatch, sortByBestMatch } from '@acusti/matchmaking';

const items = ['apple', 'banana', 'cherry', 'date'];

getBestMatch({ items, text: 'app' }); // 'apple'
sortByBestMatch({ items, text: 'a' }); // ['apple', 'banana', 'date', 'cherry']
```

### Key Exports

- **`sortByBestMatch`**
  (`({ items, text, excludeMismatches? }) => string[]`): Returns `items`
  ordered from the best match for `text` to the worst;
  `excludeMismatches: true` leaves out poor matches.
- **`getBestMatch`** (`({ items, text, excludeMismatches? }) => string`):
  Returns the first item `sortByBestMatch` would return, or `undefined` if
  there is none.
- **`getMatchScore`** (`(item, text, isSanitized?) => number`): Scores one
  item against `text`, from 0 (no match) to 1 (exact match).

## Usage

### Leaving out poor matches

By default every item comes back, best match first. With
`excludeMismatches: true`, items that score below 0.81 on the
[`getMatchScore`](#getmatchscore) scale are left out:

```ts
import { sortByBestMatch } from '@acusti/matchmaking';

const states = [
    'Alabama',
    'Alaska',
    'Kansas',
    'Maine',
    'Maryland',
    'Texas',
];

sortByBestMatch({ items: states, text: 'ma' });
// ['Maine', 'Maryland', 'Alabama', 'Kansas', 'Texas', 'Alaska']

sortByBestMatch({ items: states, text: 'ma', excludeMismatches: true });
// ['Maine', 'Maryland', 'Alabama', 'Kansas']
```

### How items are ranked

- Case and whitespace around the item and the text are ignored. An exact
  match scores 1.
- An item that contains the text ranks above every item that doesn’t. A
  match that starts a word ranks above one inside a word, and an earlier
  match above a later one, so `'cat'` finds `'Wild Cat'` before `'Bobcat'`.
- A text that contains the whole item (the item plus a stray keystroke,
  say) ranks next, lower the further into the text the item starts.
- Any other item is compared with the text character by character from the
  start. Characters with close character codes count as a near miss
  (`'abd'` is close to `'abc'`), and a run of exact matches from the start
  counts extra.
- When the text is a number, with or without a sign or unit (`'12'`,
  `'-5'`, `'12px'`):
    - an item that starts with a number ranks by how near that number is,
      so `'6'` finds `'7px'` before `'36px'`;
    - between numbers as near as each other, the typed unit comes first
      (`'3px'` finds `'2px'` before `'2em'`);
    - a thousands separator is part of the number (`'1,000'`);
    - an item where the typed number starts a word contains it (`'1'` finds
      `'11px'`, and `'5'` finds `'2 × 5'`), while a number inside another
      number ranks by value (`'1'` finds `'21px'` after `'7px'`);
    - an item that neither starts with a number nor contains the typed one
      scores a hundredth of what it would otherwise, so `'6px'` finds
      `'4px'` before `'px'` or `'auto'`, though `'0hio'` still finds
      `'Ohio'`.
- Items that score the same keep their order from `items`.

```ts
import { getBestMatch, sortByBestMatch } from '@acusti/matchmaking';

sortByBestMatch({ items: ['Bobcat', 'Cart', 'Wild Cat'], text: 'cat' });
// ['Wild Cat', 'Bobcat', 'Cart']

sortByBestMatch({ items: ['36px', '7px', '21px', '11px'], text: '1' });
// ['11px', '7px', '21px', '36px']

getBestMatch({ items: ['7px', '11px', '18px', '36px'], text: '15' }); // '18px'
getBestMatch({ items: ['px', 'auto', '4px'], text: '6px' }); // '4px'
```

### Matching objects

Match the names, then look each result up. A `Map` keeps it to one pass, as
long as the names are unique:

```ts
import { sortByBestMatch } from '@acusti/matchmaking';

const products = [
    { id: 1, name: 'Desk Lamp' },
    { id: 2, name: 'Desk Chair' },
    { id: 3, name: 'Bookshelf' },
];
const productsByName = new Map(
    products.map((product) => [product.name, product]),
);

const results = sortByBestMatch({
    excludeMismatches: true,
    items: [...productsByName.keys()],
    text: 'desk',
}).map((name) => productsByName.get(name));

results.map((product) => product?.id); // [1, 2]
```

## API Reference

The options type isn’t exported. To name it, use
`Parameters<typeof sortByBestMatch>[0]`.

### sortByBestMatch

```ts
declare const sortByBestMatch: (payload: {
    excludeMismatches?: boolean;
    items: Array<string>;
    text: string;
}) => string[];
```

Returns a new array of `items`, best match first (see
[How items are ranked](#how-items-are-ranked)). It never changes `items`,
but when `text` is empty or only whitespace, or `items` is empty, it
returns `items` itself, unsorted.

- `items`: the strings to rank. The type is a mutable array, so spread a
  readonly one (`[...items]`).
- `text`: the search text.
- `excludeMismatches`: leave out items that score below 0.81 on the
  [`getMatchScore`](#getmatchscore) scale. Default `false`.

### getBestMatch

```ts
declare const getBestMatch: (payload: {
    excludeMismatches?: boolean;
    items: Array<string>;
    text: string;
}) => string;
```

Takes the same options as [`sortByBestMatch`](#sortbybestmatch) and returns
the first item of its result. Its type says `string`, but it returns
`undefined` when `items` is empty or `excludeMismatches` leaves out every
item. When `text` is empty or only whitespace, it returns `items[0]`
without ranking anything.

### getMatchScore

```ts
declare const getMatchScore: (
    item: string,
    text: string,
    isSanitized?: boolean,
) => number;
```

Scores how well `item` matches `text`, from 0 to 1. It returns 1 for an
exact match (ignoring case and whitespace around either string) and 0 when
one string is empty and the other isn’t. Two empty strings are an exact
match and score 1. Note the order: the item first, then the text.

- `item`: the string to score.
- `text`: the search text.
- `isSanitized`: pass `true` when both strings are already trimmed and
  uppercased, to skip doing it again. Default `false`.

## Caveats

- It needs a runtime with Unicode property escapes in regular expressions
  (`\p{L}`, ES2018).
