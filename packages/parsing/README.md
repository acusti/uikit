# @acusti/parsing

[![Open on npmx.dev](https://npmx.dev/api/registry/badge/version/@acusti/parsing)](https://npmx.dev/package/@acusti/parsing)
[![minzip size](https://bundlebadge.acusti.ca/minzip/@acusti/parsing)](https://bundlebadge.acusti.ca/package/@acusti/parsing)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/dependencies/@acusti/parsing)](https://npmx.dev/package/@acusti/parsing)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/downloads-month/@acusti/parsing)](https://npmx.dev/package/@acusti/parsing)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/updated/@acusti/parsing)](https://npmx.dev/package/@acusti/parsing)

`parseAsJSON` reads the JSON in a response from a large language model
(LLM), even when the model wrapped it in prose or a code block, broke its
syntax, or hasn’t finished writing it. It returns the parsed `value` along
with the text before it (`preamble`) and after it (`postscript`).

Use it when you prompt a model for JSON and want to show the result while
it streams in (see
[Reading a response as it streams in](#reading-a-response-as-it-streams-in)),
or when the model’s JSON isn’t always valid. If a text is always valid JSON
and you want an error when it isn’t, `JSON.parse` is all you need. If your
model or API offers a structured output or JSON mode, turning it on makes
repairs rarer, and `parseAsJSON` can still read the response while it
streams.

## Installation

```bash
npm install @acusti/parsing
```

## Quick Start

```ts
import { parseAsJSON } from '@acusti/parsing';

// an LLM might leave the outer object unclosed
const result =
    parseAsJSON(`Sure, here’s the JSON for the “Contact Form” page:
{
    "heading": "Get in Touch",
    "form": {
        "email": "info@example.net",
        "message": "Please enter your message below"
    }
`);

result.preamble; // 'Sure, here’s the JSON for the “Contact Form” page:'
result.value;
// {
//     heading: 'Get in Touch',
//     form: { email: 'info@example.net', message: 'Please enter your message below' },
// }
result.postscript; // ''
```

### Key Exports

- **`parseAsJSON`** (`(text: string) => { preamble, value, postscript }`):
  Finds the JSON in `text` and repairs it, returning it as `value` (or
  `null` if none could be read) with the text before it as `preamble` and
  the text after it as `postscript`.

## Usage

### What it handles and what it doesn’t

It reads:

- JSON with prose before or after it, or in a code block (a ` ```json `
  fence, with or without its closing fence; see
  [Where the JSON is in the text](#where-the-json-is-in-the-text)).
- Objects, arrays and strings left open, as in a response that was cut off
  or is still streaming in (see
  [Reading a response as it streams in](#reading-a-response-as-it-streams-in)).
- An object closed too early, with more members after its closing brace.
- Comments (`//` and `/* */`), which are left out.
- Trailing commas: `'{"a": 1,}'` gives `{ a: 1 }`.
- [Raw line breaks, tabs and other control characters](#raw-line-breaks-and-other-control-characters-in-a-string)
  in a string.
- [Quote marks in a string that aren’t escaped](#quote-marks-in-a-string-that-arent-escaped),
  and
  [backslashes that start no escape](#backslashes-that-start-no-escape).
- A member with its [key or its value left out](#keys-or-values-left-out).
- A thinking model’s `<think>` reasoning, and ChatML tokens such as
  `<|im_end|>` (see
  [Reasoning and chat tokens](#reasoning-and-chat-tokens)).
- A text that is wholly valid JSON, which is returned as it is, even a bare
  number or string: `'42'` gives `42`, but `'Answer: 42'` gives `null`.
- `null` or `undefined` in place of a string, which gives `value: null`.

It doesn’t read:

- Keys without quote marks or with single quote marks: `"{'a': 1}"` gives
  `null`.
- A markdown table, or a list of `"key": "value"` lines with no braces
  around it.

````ts
import { parseAsJSON } from '@acusti/parsing';

// an LLM might close the outer object too early, then carry on
parseAsJSON(
    '```json\n{"heading":"Organic Produce","subheading":"Why Go Organic"},"items":[{"heading":"Fruits"},{"heading":"Vegetables"}]}\n```',
).value;
// {
//     heading: 'Organic Produce',
//     subheading: 'Why Go Organic',
//     items: [{ heading: 'Fruits' }, { heading: 'Vegetables' }],
// }

// or annotate the JSON with comments, which are left out
parseAsJSON(
    '{\n  // in seconds\n  "timeout": 30, // the default\n  "url": "https://example.com" /* the link */\n}',
).value;
// { timeout: 30, url: 'https://example.com' }
````

Each repair is there because a model plausibly writes text that way, and
each one costs bundle size, upkeep and room for bugs. So a text that no
model is likely to write may come back as `null`, or be read in a way you
wouldn’t guess. If a response that a model did write is read wrongly,
please [open an issue][] with the text, or one shaped like it. The [unit
tests][] show many more of the responses it can read.

### The preamble and the postscript

`preamble` is the text before the JSON, and `postscript` the text after it,
each `''` if there is none. Both are cleaned up a little:

- Each is trimmed, and the first line in each that is only a code fence
  (` ``` ` or ` ```json `, say) is removed. That is usually a fence of the
  JSON’s own code block.
- A comma that the postscript starts with is dropped, and a postscript with
  no ASCII letter, digit or underscore in it is `''`.
- A thinking model’s reasoning comes first in the preamble (see
  [Reasoning and chat tokens](#reasoning-and-chat-tokens)).
- When `value` is `null`, the preamble holds all of the text, cleaned up
  the same way.

A second value in the text is left in the postscript, and you can call
`parseAsJSON` on the postscript to read it. Because of the fence-line
removal, though, a code block in another language after the JSON loses its
opening fence, and is then read as JSON:

````ts
import { parseAsJSON } from '@acusti/parsing';

const result = parseAsJSON(
    '{"name": "Ann"}\nOr in Python:\n```python\n{"name": "Bo"}\n```',
);

result.value; // { name: 'Ann' }
result.postscript; // 'Or in Python:\n\n{"name": "Bo"}\n```'
parseAsJSON(result.postscript).value; // { name: 'Bo' }
````

### Reading a response as it streams in

You can call `parseAsJSON` again each time more of the text arrives, to
show a response as it builds. A text that is valid JSON as far as it goes
is read as far as it goes, and each reading is a prefix of the finished
value: anything the text can’t yet be sure of is left out, so a reading
never holds something the finished one won’t. A text that needs repairs is
read as well as the repairs allow, which may not be a prefix of what it
reads as later.

- A string is read up to where it stops, less an escape sequence that the
  text ends partway through.
- A key, or a `true`, `false`, `null` or number, that the text ends partway
  through is left out until it is whole.
- A number that the text ends on is left out too, because more of it may be
  coming: `"rating": 4` could become `4.5` or `45`. It is read once a
  comma, a closing bracket or whitespace follows it.
- A key that is whole but has no value yet holds `''` until its value
  starts. This is the only placeholder.

```ts
import { parseAsJSON } from '@acusti/parsing';

parseAsJSON('{"heading": "Our Story", "rating": 4').value;
// { heading: 'Our Story' }

parseAsJSON('{"heading": "Our Story", "rating": 4.5, "isLive": tr').value;
// { heading: 'Our Story', rating: 4.5 }

parseAsJSON('{"heading": "Our Story", "items": [{"name": "A ta').value;
// { heading: 'Our Story', items: [{ name: 'A ta' }] }

parseAsJSON('{"heading": "Our Story", "subheading":').value;
// { heading: 'Our Story', subheading: '' }
```

`parseAsJSON` can’t tell a text that is still arriving from one that
finished without its closing brackets. If you know that a text is complete,
add a line break to its end (any whitespace will do), and a number that it
ends on is read:

```ts
import { parseAsJSON } from '@acusti/parsing';

parseAsJSON('{"count": 12').value; // {}
parseAsJSON('{"count": 12' + '\n').value; // { count: 12 }
```

### Where the JSON is in the text

`parseAsJSON` reads the first JSON object or array in the text. If the text
has a code block with JSON in it, it reads that one instead.

#### Code blocks

The JSON in a code block is the value, whatever comes before the block:
prose, code, or another object or array.

- A code block starts at a fence: a line of ` ``` ` and an optional
  language. It counts if the fence has no language or the language is
  `json`, `jsonc`, `json5` or `jsonl`, and if the block starts with JSON,
  after any comments. A block in another language is code, and never takes
  the place of a value before it.
- The block doesn’t need a closing fence, so this holds while the text
  streams in.
- Fences aren’t paired up into blocks, so JSON right after the fence that
  closes a block of code is taken for JSON in a block.
- If the JSON in a block with one of those languages can’t be read (see
  [An object or array that can’t be read](#an-object-or-array-that-cant-be-read)),
  what comes before the block isn’t returned in its place. After a fence
  with no language, only JSON that can be read counts.
- A code block inside one of the JSON’s own strings is part of the string.

#### Reasoning and chat tokens

A thinking model’s reasoning is always part of the `preamble`, even if it
holds a draft of the JSON. It is the `<think>` block that the text starts
with, through `</think>`. The opening tag is optional, because the chat
templates of some models (such as DeepSeek-R1 and QwQ) end the prompt with
it instead of putting it in the response. Without the opening tag, the
`</think>` has to start a line.

- The text after the reasoning is read as if the reasoning weren’t there.
  The reasoning, tags and all, comes first in the `preamble`, before any
  prose that comes before the JSON.
- While a block that the text starts with is still open, the `value` is
  `null`.
- A `<think>` or `</think>` anywhere else is regular text.

A raw completion from a model that uses ChatML (such as Qwen) ends with
`<|im_end|>`, and may start with `<|im_start|>` and the role, a lowercase
word on a line of its own (`assistant`). These are left out, and aren’t
part of the `preamble` or the `postscript`. The end token shows that the
text is whole, as a line break at its end does (see
[Reading a response as it streams in](#reading-a-response-as-it-streams-in)),
so a number right before it is read. A token anywhere else, such as in one
of the JSON’s strings, is kept as it is, and so is one that the text ends
partway through.

#### Where the JSON starts

The JSON starts at the first `{` that opens an object or `[` that opens an
array. A bracket in the preamble that isn’t JSON is passed over, such as
`{placeholders}`, a citation (`[1]`), a task list box (`- [ ]`) or a set
(`{"a", "b"}`).

Prose has empty objects and arrays too, and arrays that start with a number
or with `true`, `false` or `null`. One of those, or a set, is only taken
for the JSON if it starts a line or follows a colon, and nothing follows it
on its line but a full stop, a comma or a semicolon and a comment, or,
after a brace, a key (`Here it is: {} "a": "b"}` is an object that was
closed too early).

#### An object or array that can’t be read

An object or array that can’t be read isn’t read from one of its members
instead. That is a `{` or `[` that starts a line or follows a colon and
whose first member is one JSON doesn’t allow: a key with no quote marks,
with single ones or with only its closing one, or a comma. Unless JSON
after it is read, the `value` is `null`, also while the text streams in.

- What follows its closing bracket is still read. That text is more often
  JavaScript or Python than JSON, so to find the bracket, strings are read
  as all three write them: in single or double quote marks, closed on the
  line they open on, with no letter, digit or underscore right outside
  their quote marks (so an inches mark or an apostrophe opens no string). A
  string in double quote marks can also run over line breaks, as it may in
  JSON with markdown in it: from a quote mark with no pair on its line,
  where a value starts, to the next quote mark with no pair on its line.
- A code block that starts before its closing bracket is still read too. A
  code block in one of its double-quoted strings or in one of its comments
  is part of it, unless it is a block that counts (see
  [Code blocks](#code-blocks)) and starts with JSON that can be read. That
  block ends it, and what follows is read like any other text.

#### Where the JSON ends

- If the value is valid JSON, it is parsed as it is, unless a key follows
  an object’s closing brace, with or without spaces or tabs before its
  colon. Then the object was closed too early, and is repaired. Otherwise,
  only a value that is unfinished or malformed is repaired.
- A line that starts with a letter after a member of an object or array,
  such as a line of prose, ends the JSON, whether or not a comma comes
  before it or a closing bracket follows it. It isn’t taken for a key or an
  item, and it starts the `postscript`. After a key’s colon, such a line
  ends the JSON too, and the key holds `''`. (Where a value is due, after a
  colon or after a comma in an array, a `true`, `false` or `null` is a
  value.)
- A second value is left in the `postscript` (see
  [The preamble and the postscript](#the-preamble-and-the-postscript)).

````ts
import { parseAsJSON } from '@acusti/parsing';

parseAsJSON(
    'As in [1], use {placeholders}: {"a": "b"} and then {"c": "d"}',
);
// {
//     preamble: 'As in [1], use {placeholders}:',
//     value: { a: 'b' },
//     postscript: 'and then {"c": "d"}',
// }

parseAsJSON('The sizes are: [1, 2]').value; // [1, 2]
parseAsJSON('The sizes are [1, 2].').value; // null
parseAsJSON('The sizes are: [1, 2] in inches').value; // null

parseAsJSON('{ name: "Ann", "address": {"city": "Oslo"} }').value; // null
parseAsJSON('{ end: \']\' }\nAs JSON:\n{"end": "]"}').value; // { end: ']' }

parseAsJSON('Call go({"y": 1}) first:\n```json\n{"a": 1}\n```').value; // { a: 1 }
parseAsJSON('Use {"y": 1} like so:\n```json\n{ a: "b" }\n```').value; // null

parseAsJSON(
    '<think>\nA first try:\n{"heading": "Hello"}\nToo plain.\n</think>\n\n{"heading": "Welcome home"}',
);
// {
//     preamble: '<think>\nA first try:\n{"heading": "Hello"}\nToo plain.\n</think>',
//     value: { heading: 'Welcome home' },
//     postscript: '',
// }

parseAsJSON('<think>\nA first try:\n{"heading": "Hello"}\nToo').value; // null

parseAsJSON('{"tags": ["pasta", "salad"\nHope this helps!');
// { preamble: '', value: { tags: ['pasta', 'salad'] }, postscript: 'Hope this helps!' }

parseAsJSON('<|im_start|>assistant\n{"a": "b"}<|im_end|>');
// { preamble: '', value: { a: 'b' }, postscript: '' }
````

### Keys or values left out

A model can leave out a member’s key, or its value, so that a string stands
alone in an object where a key and its value were due. `parseAsJSON` can’t
tell which of the two is missing and doesn’t guess: the string is kept as a
key with `''` for its value, wherever it is in its object, and the rest of
the text is read.

```ts
import { parseAsJSON } from '@acusti/parsing';

parseAsJSON(
    '{"sections": [{"category": "hero", "variant": "a"}, {"features", "variant": "b"}]}',
).value;
// {
//     sections: [
//         { category: 'hero', variant: 'a' },
//         { features: '', variant: 'b' },
//     ],
// }

parseAsJSON('{"heading": "Our Story", "subheading", "items": []}').value;
// { heading: 'Our Story', subheading: '', items: [] }

parseAsJSON('{"heading": "Our Story", "subheading"}').value;
// { heading: 'Our Story', subheading: '' }
```

### Raw line breaks and other control characters in a string

JSON doesn’t allow a raw line break in a string (`\n` stands for one), but
a model that writes markdown or code in a string sometimes puts one in.
`parseAsJSON` reads a raw line break as part of the string, whatever the
next line starts with: a markdown link, a citation, a task list box, a
placeholder or code. The one exception is a key, covered next. It does the
same for a raw tab (tab-indented code, columns copied from a spreadsheet),
a raw carriage return (a CRLF line break) and every other control character
JSON leaves out of a string (U+0000 to U+001F).

```ts
import { parseAsJSON } from '@acusti/parsing';

parseAsJSON(
    '{"body": "See the docs\n[here](https://example.com) for more", "b": "c"}',
).value;
// { body: 'See the docs\n[here](https://example.com) for more', b: 'c' }

parseAsJSON('{"body": "See the docs\n[').value;
// { body: 'See the docs\n[' }

parseAsJSON('{"code": "if (x) {\n\treturn 1;\n}"}').value;
// { code: 'if (x) {\n\treturn 1;\n}' }

parseAsJSON('{"body": "See\r\n[here](https://example.com)"}').value;
// { body: 'See\r\n[here](https://example.com)' }
```

In an object, a line that starts with a key and its colon (with or without
spaces or tabs between them) ends a string that was never closed. A model
sometimes drops the closing quote mark at the end of a line, and this way
the key after it is still read.

```ts
import { parseAsJSON } from '@acusti/parsing';

parseAsJSON('{\n"label": "Go\n"rating": 5\n}').value; // { label: 'Go', rating: 5 }
parseAsJSON('{\n"label" : "Go\n"rating" : 5\n}').value; // { label: 'Go', rating: 5 }
```

So a line break before a bracket doesn’t end a string. A string that is
never closed runs on over the lines after it, up to a quote mark that looks
like the end of a string or a line that starts with a key, and it takes in
an object or array that follows it on a line of its own. When that object’s
members are on lines of their own, they are read as the outer object’s, and
its brace stays in the string. When it is written on one line, the `value`
is usually `null`.

```ts
import { parseAsJSON } from '@acusti/parsing';

parseAsJSON('{\n"a": "one\n{\n"b": 2\n}\n}').value; // { a: 'one\n{', b: 2 }
parseAsJSON('{"a": "one\n{"b": 2}}').value; // null
```

### Quote marks in a string that aren’t escaped

A model sometimes leaves the backslash off a quote mark in a string.
`parseAsJSON` takes a quote mark in a string for the one that closes it
when a colon follows it, or a comma and the next key or item, with any
spaces or tabs around them. It also does when no other quote mark follows
it before the end of its line, or before the bracket that would close its
object or array. Any other quote mark is kept in the string.

```ts
import { parseAsJSON } from '@acusti/parsing';

parseAsJSON('{"quote": "She said "yes" to it" , "next": "Go"}').value;
// { quote: 'She said "yes" to it', next: 'Go' }

parseAsJSON('{"tip": "Say "yes" , then go", "next": "Go"}').value;
// { tip: 'Say "yes" , then go', next: 'Go' }
```

So a quoted word in prose followed by a comma and another quoted word ends
the string, and the next quoted word is read as a key:

```ts
import { parseAsJSON } from '@acusti/parsing';

parseAsJSON('{"tip": "Pick "yes" , "no" or both", "next": "Go"}').value;
// { tip: 'Pick "yes', 'no" or both': '', next: 'Go' }
```

Two quote marks side by side are repaired too (an empty attribute value in
a string of HTML, say): the string carries on past them, through any CSS,
scripts and line breaks after them. They end a string only where what
follows the second one ends a string:

- a colon;
- a comma and the next key or item, which may start on a line of its own;
- a closing bracket (with or without a trailing comma before it) followed
  by a comma and the next member or item, another bracket, a closing code
  fence or the end of the text.

The bracket that closes the root ends the string too when no quote mark
comes after it, so text after the JSON that has no quote marks stays
outside it. A pair also ends a string where the second quote mark opens a
key (a colon follows the string that it opens).

```ts
import { parseAsJSON } from '@acusti/parsing';

parseAsJSON('{"html": "<p id=\\"a\\" hidden="">x</p>", "n": 1}').value;
// { html: '<p id="a" hidden="">x</p>', n: 1 }

parseAsJSON(
    '{"css": ".a::before { content: ""; } .b { color: red; }", "n": 1}',
).value;
// { css: '.a::before { content: ""; } .b { color: red; }', n: 1 }

parseAsJSON('{\n  "summary": "The team voted "yes"",\n  "next": "Ship"\n}')
    .value;
// { summary: 'The team voted "yes"', next: 'Ship' }

parseAsJSON('{"b": 1, "a": "voted "yes""}\nDone.');
// { postscript: 'Done.', preamble: '', value: { b: 1, a: 'voted "yes"' } }

parseAsJSON('{"a": "x""b": 1}').value; // { a: 'x', b: 1 }
```

### Backslashes that start no escape

JSON has few escapes: a backslash before a quote mark, a backslash, `/`,
`b`, `f`, `n`, `r`, `t`, or `u` and four hexadecimal digits. A model
sometimes writes a backslash before something else. `parseAsJSON` drops it
before an apostrophe, as JavaScript writes one. Before a control character,
it drops the backslash too (see
[Raw line breaks and other control characters in a string](#raw-line-breaks-and-other-control-characters-in-a-string)).
Before any other character, it keeps the backslash, as a Windows path, a
regular expression, CSS or a LaTeX command has it. A backslash that does
start an escape is read as one, as `JSON.parse` reads it: `\frac` has a
form feed in it, and `C:\new` a line break.

```ts
import { parseAsJSON } from '@acusti/parsing';

parseAsJSON('{"css": "a {\\ b: c; }", "tip": "don\\\'t"}').value;
// { css: 'a {\\ b: c; }', tip: "don't" }

parseAsJSON('{"path": "C:\\Users\\Ann", "re": "\\d+"}').value;
// { path: 'C:\\Users\\Ann', re: '\\d+' }
```

## API Reference

### parseAsJSON

```ts
declare function parseAsJSON(text: string): {
    postscript: string;
    preamble: string;
    value:
        | null
        | Array<unknown>
        | boolean
        | Record<string, unknown>
        | number
        | string;
};
```

The package’s only export. Its result type isn’t exported; use
`ReturnType<typeof parseAsJSON>` to name it.

- `text`: the text to read, such as an LLM’s response so far.
- `value`: the JSON that was read, or `null` if none could be. A text that
  is wholly valid JSON comes back as it is, even a bare number, string or
  boolean.
- `preamble`: the text before the JSON. See
  [The preamble and the postscript](#the-preamble-and-the-postscript).
- `postscript`: the text after the JSON.

[unit tests]:
    https://github.com/acusti/uikit/blob/main/packages/parsing/src/parse-as-json.test.ts
[open an issue]: https://github.com/acusti/uikit/issues
