# @acusti/textual

[![Open on npmx.dev](https://npmx.dev/api/registry/badge/version/@acusti/textual)](https://npmx.dev/package/@acusti/textual)
[![minzip size](https://bundlebadge.acusti.ca/minzip/@acusti/textual)](https://bundlebadge.acusti.ca/package/@acusti/textual)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/dependencies/@acusti/textual)](https://npmx.dev/package/@acusti/textual)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/downloads-month/@acusti/textual)](https://npmx.dev/package/@acusti/textual)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/updated/@acusti/textual)](https://npmx.dev/package/@acusti/textual)

`@acusti/textual` has three small functions for showing people’s names in a
UI: `capitalize` uppercases the first letter of each word, `getInitials`
picks the initials for an avatar, and `getNameFromEmail` turns an email
address into a display name. They run anywhere JavaScript does, with no
DOM.

If you only need capitalized text on screen, CSS
`text-transform: capitalize` may be enough; use `capitalize` when you need
the string itself, e.g. to save it or to build initials from it. All three
handle Latin script only (see [Which letters count](#which-letters-count)),
so they don’t fit names written in Cyrillic, Greek, CJK or other scripts.

## Installation

```bash
npm install @acusti/textual
```

## Quick Start

```ts
import {
    capitalize,
    getInitials,
    getNameFromEmail,
} from '@acusti/textual';

capitalize('hello world'); // 'Hello World'
getInitials('Ada Lovelace'); // 'AL'
getNameFromEmail('ada.lovelace@example.com'); // 'Ada Lovelace'
```

### Key Exports

- **`capitalize`** (`(text: string) => string`): Uppercases the first
  letter of each word, similar to CSS `text-transform: capitalize`.
- **`getInitials`** (`(name: string, maxLength?: number) => string`):
  Returns up to `maxLength` (default 3) uppercase initials for a name.
- **`getNameFromEmail`** (`(email: string) => string`): Turns the part of
  an email address before the `@` into a capitalized display name.

## Usage

### Which letters count

A letter here is an ASCII letter or digit, or a character from U+00C0 to
U+017E other than `×` (U+00D7) and `÷` (U+00F7): the letters of Latin-1
Supplement and Latin Extended-A. Text in other scripts is passed over:
`capitalize` leaves it as it is, and `getInitials` finds no initials in a
name of two or more words (for one word, see [Caveats](#caveats)).

```ts
import { capitalize, getInitials } from '@acusti/textual';

capitalize('josé maría'); // 'José María'
getInitials('ólafur arnalds'); // 'ÓA'

capitalize('иван петров'); // 'иван петров'
getInitials('Иван Петров'); // ''
```

### How capitalize differs from CSS

`capitalize` is similar to `text-transform: capitalize`, not the same:

- A word starts after whitespace, `.` or `-`, so `'hello.world'` becomes
  `'Hello.World'` and `'mary-jane watson'` becomes `'Mary-Jane Watson'`.
- It changes only the first letter of each word and never lowercases the
  rest: `'iOS app'` becomes `'IOS App'`.
- It uses `toLocaleUpperCase`, so a `'ß'` that starts a word becomes
  `'SS'`, where CSS gives `'Ss'`.

### How getInitials picks initials

The name is trimmed first. A name with a space in it gives the first letter
of each word (words split at whitespace, `.` and `-`), up to `maxLength`:

```ts
import { getInitials } from '@acusti/textual';

getInitials('Mary-Jane Watson'); // 'MJW'
getInitials('Dr. Martin Luther King Jr.'); // 'DML'
getInitials('martin luther king jr', 4); // 'MLKJ'
```

A name with no space in it is read as one word, which gives its capital
letters A–Z and its digits, cut to `maxLength`. A word with neither gives
its first letter, uppercased, when it has a letter in the sense of
[Which letters count](#which-letters-count); for a word with none, see
[Caveats](#caveats). A name split only by tabs counts as one word too.

```ts
import { getInitials } from '@acusti/textual';

getInitials('BigO'); // 'BO'
getInitials('R2D2'); // 'R2D'
getInitials('john'); // 'J'
```

### How getNameFromEmail builds a name

It takes the text before the first `@` (or the whole string, if there’s no
`@`), lowercases all of it, splits it at `.` and `+`, capitalizes each part
and joins the parts with spaces. Only `.` and `+` separate words: a `-` or
`_` stays in the name, though `capitalize` still starts a new word after a
`-`.

```ts
import { getNameFromEmail } from '@acusti/textual';

getNameFromEmail('JOHN.DOE@example.com'); // 'John Doe'
getNameFromEmail('ada.lovelace+news@example.com'); // 'Ada Lovelace News'
getNameFromEmail('jean-luc.picard@example.com'); // 'Jean-Luc Picard'
getNameFromEmail('mary_jane@example.com'); // 'Mary_jane'
getNameFromEmail('FDRoosevelt@example.com'); // 'Fdroosevelt'
```

### An avatar with initials

```tsx
import { getInitials, getNameFromEmail } from '@acusti/textual';

type User = { avatarURL?: string; email: string; name?: string };

export function UserAvatar({ user }: { user: User }) {
    const displayName = user.name || getNameFromEmail(user.email);
    return user.avatarURL ? (
        <img alt={displayName} src={user.avatarURL} />
    ) : (
        <span aria-label={displayName} className="avatar" role="img">
            {getInitials(displayName, 2)}
        </span>
    );
}
```

## API Reference

### capitalize

```ts
declare const capitalize: (text: string) => string;
```

Returns `text` with the first letter of each word uppercased. See
[How capitalize differs from CSS](#how-capitalize-differs-from-css).

### getInitials

```ts
declare const getInitials: (name: string, maxLength?: number) => string;
```

Returns the uppercase initials of `name`, or `''` for an empty name or a
name of two or more words with none (for a single word, see
[Caveats](#caveats)). See
[How getInitials picks initials](#how-getinitials-picks-initials).

- `name`: the name to read. Whitespace around it is ignored.
- `maxLength`: the most initials to return. Default `3`. The cut counts
  characters, and an initial can uppercase to two (`'ß'` gives `'SS'`), so
  the result can be longer: `getInitials('ß', 1)` returns `'SS'`.

### getNameFromEmail

```ts
declare const getNameFromEmail: (email: string) => string;
```

Returns a display name made from the part of `email` before the `@`, or
`''` for an empty string. See
[How getNameFromEmail builds a name](#how-getnamefromemail-builds-a-name).

## Caveats

- Each function takes a string and throws a `TypeError` for anything else,
  including `null` and `undefined`.
- Don’t rely on what `getInitials` returns for a single word with no
  capital letter A–Z that has digits or no Latin letters (such as
  `'user123'` or `'Иван'`); it may change in a later version.
