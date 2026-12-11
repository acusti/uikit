# @acusti/parsing

[![Open on npmx.dev](https://npmx.dev/api/registry/badge/version/@acusti/parsing)](https://npmx.dev/package/@acusti/parsing)
[![minzip size](https://bundlebadge.acusti.ca/minzip/@acusti/parsing)](https://bundlebadge.acusti.ca/package/@acusti/parsing)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/dependencies/@acusti/parsing)](https://npmx.dev/package/@acusti/parsing)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/downloads-month/@acusti/parsing)](https://npmx.dev/package/@acusti/parsing)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/updated/@acusti/parsing)](https://npmx.dev/package/@acusti/parsing)

`@acusti/parsing` exports `parseAsJSON`, a function that takes a string and
attempts to parse it as JSON. It returns `{ preamble, value, postscript }`:
`value` is the resulting JS value, or `null` if the string defeated all
attempts at parsing it, and `preamble` and `postscript` are the text that
came before and after the JSON (each an empty string if there was none).
This is especially useful for generative AI when you prompt an LLM to
generate a response in JSON: `parseAsJSON` identifies any preamble and
postscript and separates them from the JSON data, and it can successfully
and usefully parse an incomplete response as it streams in (see
[Reading a response as it streams in](#reading-a-response-as-it-streams-in)).

The [unit tests][] show the kinds of LLM responses and syntax errors that
the package can fix and convert into a valid result.

## Installation

```bash
npm install @acusti/parsing
# or
yarn add @acusti/parsing
```

## Quick Start

Import `parseAsJSON` (it’s a named export) and pass a string to it:

```js
import { parseAsJSON } from '@acusti/parsing';

// it might neglect to close the outer curly braces
const { preamble, value } =
    parseAsJSON(`  Sure, here's an example of a JSON response for the "Contact Form" page:
{
    "heading": "Get in Touch",
    "form": {
        "email": "info@example.net",
        "message": "Please enter your message or inquiry below"
    }
`);
/* value is:
{
    heading: 'Get in Touch',
    form: {
        email: 'info@example.net',
        message: 'Please enter your message or inquiry below',
    },
}
and preamble is:
'Sure, here\'s an example of a JSON response for the "Contact Form" page:'
*/
```

### Key Exports

- **`parseAsJSON`**
  (`(text: string) => { preamble: string; value: unknown; postscript: string }`):
  Extracts and repairs the first JSON object or array (or JSON code block)
  in `text`, returning `value` (or `null` if unparseable) alongside any
  surrounding `preamble` and `postscript` text.

## More Examples

````js
import { parseAsJSON } from '@acusti/parsing';

// it might prematurely close the outer JSON object even though the content continues
parseAsJSON(
    '```json\n{"heading":"Organic Produce","subheading":"The Benefits of Going Organic","description":"Organic produce is grown without the use of synthetic pesticides, herbicides, or fertilizers."},"items":[{"heading":"Organic Fruits","subheading":"Nature\'s Sweet Treats"},{"heading":"Organic Vegetables","subheading":"Fresh from the Garden"}]}\n```',
).value;
/* results in:
{
    heading: 'Organic Produce',
    subheading: 'The Benefits of Going Organic',
    description: 'Organic produce is grown without the use of synthetic pesticides, herbicides, or fertilizers.',
    items: [
        {
            heading: 'Organic Fruits',
            subheading: "Nature's Sweet Treats",
        },
        {
            heading: 'Organic Vegetables',
            subheading: 'Fresh from the Garden',
        },
    ],
}
*/

// it might annotate the JSON with comments, which are left out
parseAsJSON(
    '{\n  // in seconds\n  "timeout": 30, // the default\n  "url": "https://example.com" /* the link */\n}',
).value;
/* results in:
{
    timeout: 30,
    url: 'https://example.com',
}
*/
````

## Where the JSON is in the text

`parseAsJSON` reads the first JSON object or array in the text, or the one
in a code block if the text has a code block with JSON in it. What comes
before it is the `preamble`, and what follows it is the `postscript`.

- The JSON in a code block is the value, whatever comes before the block:
  prose, code, or another object or array.
    - A code block is what follows a fence: a line of ` ``` ` and an
      optional language. It counts if its fence has no language, or the
      language is `json`, `jsonc`, `json5` or `jsonl`, and if JSON is what
      it starts with, after any comments. A block in another language is
      code, and never takes the place of a value before it.
    - It does not have to be closed, so this holds while the text streams
      in.
    - Fences are not counted to tell one that opens a block from one that
      closes one, so JSON right after the fence that closes a block of code
      is taken for JSON in a block.
    - If the JSON in a block with one of those languages can’t be read (see
      below), what comes before the block is not returned in its place.
      After a fence with no language, only JSON that can be read counts.
    - A code block inside one of the JSON’s own strings is part of the
      string, and is not taken for it.
- A thinking model’s reasoning is always part of the `preamble`, even if it
  contains a draft of the JSON, and is demarcated as the `<think>` block
  that the text starts with through `</think>`, where the opening tag is
  optional (the chat templates of some models, such as DeepSeek-R1 and QwQ,
  end the prompt with the opening `<think>` rather than putting it in the
  response text). Without the opening tag, the `</think>` has to start a
  line.
    - The text after the reasoning is read as if the reasoning weren’t
      there, and the reasoning, tags and all, comes first in the
      `preamble`, before any prose that precedes the JSON.
    - While a block that the text starts with is open, the `value` is
      `null`.
    - A `<think>` or `</think>` anywhere else is treated as regular text.
- The JSON starts at the first `{` that opens an object or `[` that opens
  an array. A bracket in the preamble that is not JSON is passed over, such
  as `{placeholders}`, a citation (`[1]`), a task list (`- [ ]`) or a set
  (`{"a", "b"}`).
- An object or array that can’t be read is not read from one of its
  members. That is a `{` or `[` that starts a line or follows a colon, with
  a first member that JSON does not allow: a key with no quote marks, with
  single ones or with only its closing one, or a comma. The `value` is
  `null`, also while the text streams in.
    - What follows its closing bracket is still read. It is JavaScript or
      Python more often than JSON, so that bracket is found with its
      strings read as all three write them: in single or double quote
      marks, closed on the line that they open on, and with no letter,
      digit or underscore right outside their quote marks (so an inches
      mark or an apostrophe opens no string). A string in double quote
      marks can also run over line breaks, as it may in JSON with markdown
      in it: from a quote mark with no pair on its line, where a value
      starts, to the next with no pair on its line.
    - A code block that starts before it is closed is still read too. A
      code block in one of its strings in double quote marks, or in one of
      its comments, is part of it, unless it is a block that counts (see
      above) and starts with JSON that can be read. That block ends it, and
      what follows is read like any other text.
- Prose has empty objects and arrays too, arrays that open on a number or
  on `true`, `false` or `null`, and sets (`{"a", "b"}`). One of those is
  only taken for the JSON if it starts a line or follows a colon, and
  nothing follows it on its line but a full stop, a comma or a semicolon,
  and a comment, or, after a brace, a key (`Here it is: {} "a": "b"}` is an
  object that was closed too early).
- If the value is valid JSON it is parsed as it is, unless a key follows an
  object’s closing brace, with or without spaces or tabs before its colon
  (the object was closed too early, as above, and is repaired). Otherwise
  only a value that is unfinished or malformed is repaired.
- A line that starts with a letter after a member of an object or array,
  such as a line of prose, ends the JSON, whether or not a comma comes
  before it or a closing bracket follows it. It is not taken for a key or
  an item, and is the start of the `postscript`. After a key’s colon, such
  a line ends the JSON too, and the key holds `''`. (Where a value is due,
  after a comma in an array or after a colon, a `true`, `false` or `null`
  is a value.)
- A second value in the text is left in the `postscript`. To read it, call
  `parseAsJSON` on the `postscript`.
- A raw completion from a model that uses ChatML (such as Qwen) ends with
  `<|im_end|>`, and may start with `<|im_start|>` and the role, a word in
  lowercase on a line of its own (`assistant`). Those are left out, and are
  not part of the `preamble` or the `postscript`. The end token shows that
  the text is whole, as a line break at its end does (see
  [Reading a response as it streams in](#reading-a-response-as-it-streams-in)),
  so a number right before the token is read. A token anywhere else in the
  text, such as in one of the JSON’s strings, is kept as it is, and so is
  one that the text ends partway through.

````js
parseAsJSON(
    'As in [1], use {placeholders}: {"a": "b"} and then {"c": "d"}',
);
/* results in:
{
    preamble: 'As in [1], use {placeholders}:',
    value: { a: 'b' },
    postscript: 'and then {"c": "d"}',
}
*/

parseAsJSON('The sizes are: [1, 2]').value;
// [1, 2]

parseAsJSON('The sizes are [1, 2].').value;
// null

parseAsJSON('The sizes are: [1, 2] in inches').value;
// null

parseAsJSON('{ name: "Ann", "address": {"city": "Oslo"} }').value;
// null

parseAsJSON('{ end: \']\' }\nAs JSON:\n{"end": "]"}').value;
// { end: ']' }

parseAsJSON('Call go({"y": 1}) first:\n```json\n{"a": 1}\n```').value;
// { a: 1 }

parseAsJSON('Use {"y": 1} like so:\n```json\n{ a: "b" }\n```').value;
// null

parseAsJSON(
    '{"name": "Ann"}\nOr in Python:\n```python\n{"name": "Bo"}\n```',
).value;
// { name: 'Ann' }

parseAsJSON(
    '<think>\nA first try:\n{"heading": "Hello"}\nToo plain.\n</think>\n\n{"heading": "Welcome home"}',
);
/* results in:
{
    preamble: '<think>\nA first try:\n{"heading": "Hello"}\nToo plain.\n</think>',
    value: { heading: 'Welcome home' },
    postscript: '',
}
*/

parseAsJSON('<think>\nA first try:\n{"heading": "Hello"}\nToo').value;
// null

parseAsJSON('{"tags": ["pasta", "salad"\nHope this helps!');
/* results in:
{
    preamble: '',
    value: { tags: ['pasta', 'salad'] },
    postscript: 'Hope this helps!',
}
*/

parseAsJSON('<|im_start|>assistant\n{"a": "b"}<|im_end|>');
/* results in:
{
    preamble: '',
    value: { a: 'b' },
    postscript: '',
}
*/
````

A markdown table, and a list of `"key": "value"` lines with no braces
around it, are not JSON and are not read.

## Reading a response as it streams in

You can call `parseAsJSON` repeatedly on text as it streams in to support
UIs that show the response incrementally as it builds out. A text that is
JSON as far as it goes is read as far as it goes, and each reading is a
prefix of the finished value: what the text can’t yet be sure of is left
out, so a reading holds nothing that the finished one won’t. A text that
needs repairs is read as well as the repairs allow, which need not be a
prefix of what it goes on to read as.

- A string is read up to where it stops (less an escape sequence that the
  text ends partway through).
- A key, or a `true`, `false`, `null` or number, that the text ends partway
  through is left out until it is whole.
- A number that the text ends on is left out too, because more of it may be
  coming: `"rating": 4` could become `4.5` or `45`. It is read once a
  comma, a closing bracket or whitespace follows it.

The one placeholder is for a key that is whole but has no value yet, which
holds `''` until its value starts.

```js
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
with nothing cut off its end, add a line break to it (any whitespace will
do) to say so, and a number that it ends on is read:

```js
parseAsJSON('{"count": 12').value;
// {}

parseAsJSON('{"count": 12' + '\n').value;
// { count: 12 }
```

## A member with its key or its value left out

A model can leave the key out of a member, or its value, so that a string
stands alone in an object where a key and its value were due. `parseAsJSON`
can’t tell which of the two was left out, and does not guess at it: the
string is kept as a key with `''` for its value, wherever it is in its
object, and the rest of the text is read.

```js
parseAsJSON(
    '{"sections": [{"category": "hero", "variant": "a"}, {"features", "variant": "b"}]}',
).value;
/* results in:
{
    sections: [
        { category: 'hero', variant: 'a' },
        { features: '', variant: 'b' },
    ],
}
*/

parseAsJSON('{"heading": "Our Story", "subheading", "items": []}').value;
// { heading: 'Our Story', subheading: '', items: [] }

parseAsJSON('{"heading": "Our Story", "subheading"}').value;
// { heading: 'Our Story', subheading: '' }
```

## A raw line break, tab, carriage return or other control character in a string

JSON has no raw line break in a string (`\n` stands for one), but a model
that writes markdown or code in a string sometimes puts them in.
`parseAsJSON` reads each raw `\n` as part of the string, whatever the next
line starts with (bar a key, below): a markdown link, a citation, a task
list box, a placeholder, or code. It does the same for a raw tab
(tab-indented code, columns copied from a spreadsheet) and a raw carriage
return (a CRLF line break), and for any other control character, which JSON
leaves out of a string too (U+0000 to U+001F).

```js
parseAsJSON(
    '{"body": "See the docs\n[here](https://example.com) for more", "b": "c"}',
).value;
/* results in:
{
    body: 'See the docs\n[here](https://example.com) for more',
    b: 'c',
}
*/

parseAsJSON('{"body": "See the docs\n[').value;
// { body: 'See the docs\n[' }

parseAsJSON('{"code": "if (x) {\n\treturn 1;\n}"}').value;
// { code: 'if (x) {\n\treturn 1;\n}' }

parseAsJSON('{"body": "See\r\n[here](https://example.com)"}').value;
// { body: 'See\r\n[here](https://example.com)' }
```

In an object, a line that starts with a key and its colon, with or without
spaces or tabs between them, ends a string that was never closed. A model
sometimes drops the closing quote mark at the end of a line, and this way
the key after it is still read.

```js
parseAsJSON('{\n"label": "Go\n"rating": 5\n}').value;
// { label: 'Go', rating: 5 }

parseAsJSON('{\n"label" : "Go\n"rating" : 5\n}').value;
// { label: 'Go', rating: 5 }
```

So a line break before a bracket does not end a string. One that is never
closed runs on over the lines after it up to a quote mark that looks like
the end of a string (or to a line that starts with a key), and takes in an
object or array that follows it on a line of its own. Where an object’s
members follow on lines of their own, they are read as the outer object’s,
and its brace stays in the string. Where it is written on one line, the
`value` is usually `null`.

```js
parseAsJSON('{\n"a": "one\n{\n"b": 2\n}\n}').value;
// { a: 'one\n{', b: 2 }

parseAsJSON('{"a": "one\n{"b": 2}}').value;
// null
```

## A quote mark in a string that is not escaped

A model sometimes leaves the backslash off a quote mark in a string.
`parseAsJSON` takes a quote mark in a string for the one that closes it
where a colon follows it, or a comma and the next key or item, with any
spaces or tabs around them. It does too where no other quote mark follows
it before the end of its line, or before the bracket that would close its
object or array. Any other quote mark is kept in the string.

```js
parseAsJSON('{"quote": "She said "yes" to it" , "next": "Go"}').value;
// { quote: 'She said "yes" to it', next: 'Go' }

parseAsJSON('{"tip": "Say "yes" , then go", "next": "Go"}').value;
// { tip: 'Say "yes" , then go', next: 'Go' }
```

So a quoted word in prose that a comma and another quoted word follow ends
the string, and the next quoted word is read as a key:

```js
parseAsJSON('{"tip": "Pick "yes" , "no" or both", "next": "Go"}').value;
// { tip: 'Pick "yes', 'no" or both': '', next: 'Go' }
```

A pair of quote marks side by side is repaired too (an empty attribute
value in a string of HTML, say): the string carries on past it, through the
CSS, scripts and line breaks after it. It ends a string only where what
follows its second quote mark ends one: a colon, a comma and the next key
or item (which may start on a line of its own), or a closing bracket (after
a trailing comma or not) and then a comma and the next member or item,
another bracket, a closing code fence or the end of the text. The bracket
that closes the root ends it too when no quote mark comes after it, so text
after the JSON that has none is text after the JSON. A pair also ends a
string where the second opens a key (a colon follows the string that it
opens).

```js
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

parseAsJSON('{"a": "x""b": 1}').value;
// { a: 'x', b: 1 }
```

## A backslash in a string that starts no escape

JSON has few escapes: a backslash before a quote mark, a backslash, `/`,
`b`, `f`, `n`, `r`, `t`, or `u` and four hexadecimal digits. A model
sometimes writes a backslash before something else. `parseAsJSON` leaves it
out before an apostrophe (as JavaScript writes one). Before any other
character but a control character (see above, where a raw line break or tab
after one is left out too) it keeps the backslash, as a Windows path, a
regular expression, CSS or a LaTeX command has it. A backslash that does
start an escape is read as one, as `JSON.parse` reads it: `\frac` has a
form feed in it, and `C:\new` a line break.

```js
parseAsJSON('{"css": "a {\\ b: c; }", "tip": "don\\\'t"}').value;
// { css: 'a {\\ b: c; }', tip: "don't" }

parseAsJSON('{"path": "C:\\Users\\Ann", "re": "\\d+"}').value;
// { path: 'C:\\Users\\Ann', re: '\\d+' }
```

## What it repairs, and what it doesn’t

Every repair and rule in `parseAsJSON` has a cost: bytes in your bundle,
code to maintain, and more surface for bugs. To be worth that cost, each
has to have a plausible story for when a response would look that way. The
goal is not to cover as many theoretical edge cases as possible, it’s to
cover as many plausible ones as possible.

So a text that no model is likely to write may come back as `null`, or be
read in a way you wouldn’t guess, even where a rule for it is easy to
imagine. If a response that a model did write is read wrongly, please [open
an issue][] with the text, or one shaped like it. That is the story that a
new repair needs.

Again, there are more examples of the kinds of things that the parser can
handle in the [unit tests][].

Also, if you’re wondering the best way to get an LLM to return JSON, I
found the few-shot prompting approach suggested in Pinecone’s [Llama 2: AI
Developers Handbook][] helpful with a variety of different models (Llama 2
7B, OpenChat 3.5, OpenHermes 2.5, Zephyr 7B).

[unit tests]:
    https://github.com/acusti/uikit/blob/main/packages/parsing/src/parse-as-json.test.ts
[open an issue]: https://github.com/acusti/uikit/issues
[llama 2: ai developers handbook]:
    https://www.pinecone.io/learn/llama-2/#Llama-2-Chat-Prompt-Structure
