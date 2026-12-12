# @acusti/input-text

[![Open on npmx.dev](https://npmx.dev/api/registry/badge/version/@acusti/input-text)](https://npmx.dev/package/@acusti/input-text)
[![minzip size](https://bundlebadge.acusti.ca/minzip/@acusti/input-text)](https://bundlebadge.acusti.ca/package/@acusti/input-text)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/dependencies/@acusti/input-text)](https://npmx.dev/package/@acusti/input-text)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/downloads-month/@acusti/input-text)](https://npmx.dev/package/@acusti/input-text)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/updated/@acusti/input-text)](https://npmx.dev/package/@acusti/input-text)

`InputText` is a React component that renders a native `<input>`, or with
`multiLine` a `<textarea>` that grows and shrinks to fit its text. It is
semi-controlled: `initialValue` seeds the input and replaces its value
whenever the prop changes, but between changes the input keeps what the
user types, with no re-render per keystroke. On top of that it adds
select-on-focus, submit-on-Enter, discard-on-Escape and
double-click-to-edit.

Use it for a text field whose value you observe and sometimes set, such as
a rename field, a search box or a message composer. If you need a fully
controlled `value`, or an attribute that isn’t in its props, use a native
`<input>` (see [Caveats](#caveats)). It needs React 19.

See the
[Storybook documentation and examples](https://uikit.acusti.ca/storybook/?path=/docs/uikit-controls-inputtext--docs)
to try each prop.

## Installation

```bash
npm install @acusti/input-text
```

It needs `react` and `react-dom` `^19` as peer dependencies.

## Quick Start

Pass each change from `onChangeValue` back into `initialValue`. Then
setting your state, for example to `''` to clear the field, updates the
input.

```tsx
import InputText from '@acusti/input-text';
import { useState } from 'react';

export function NameField() {
    const [name, setName] = useState('');

    return (
        <>
            <InputText
                aria-label="Name"
                initialValue={name}
                onChangeValue={setName}
                selectTextOnFocus
            />
            <button onClick={() => setName('')} type="button">
                Clear
            </button>
        </>
    );
}
```

### Key Props

- **`initialValue`** (`string`, default `''`): The input’s value on mount,
  and its new value each time the prop changes. See
  [Semi-controlled value](#semi-controlled-value).
- **`onChangeValue`** (`(value: string) => unknown`): Called with the new
  value on each change, so a state setter can be passed directly.
- **`multiLine`** (`boolean`, default `false`): Renders a `<textarea>` that
  grows and shrinks to fit its text.
- **`selectTextOnFocus`** (`boolean`, default `false`): Selects the whole
  value when the input gets focus.
- **`submitOnEnter`** (`boolean`, default `false`): Enter submits the form
  that owns the input and blurs it. See
  [Keyboard behavior](#keyboard-behavior).
- **`discardOnEscape`** (`boolean`, default `false`): Escape puts back the
  last committed value and blurs the input.
- **`doubleClickToEdit`** (`boolean`, default `false`): The input stays
  read-only until it’s double-clicked, or focused and given an Enter.

## Usage

### Semi-controlled value

The input is created with `initialValue` as its default value, and from
then on the browser owns the value. When `initialValue` changes to a value
different from the last one applied, `InputText` writes it into the input,
replacing whatever was typed. A re-render with the same `initialValue`
leaves the typed text alone.

That is why the Quick Start passes each change back: if `initialValue`
stays at `''` while the user types, setting it to `''` again isn’t a
change, and the input keeps its text. Passing changes back also makes each
one the value that `discardOnEscape` returns to, so Escape then only blurs.

### Keyboard behavior

**Enter.** With `submitOnEnter`, an Enter with no modifier keys submits the
form that owns the input, with `form.requestSubmit()`, and then blurs the
input (`keepFocusOnSubmit` keeps the focus in it). The owning form is the
one named by the `form` prop, wherever it is, or else the `<form>` the
input is inside. It is submitted even where the browser wouldn’t submit it
on Enter, as in a form with several text fields and no submit button.

- In a `multiLine` input, Enter then submits instead of adding a line
  break; Shift+Enter still adds one.
- In a `multiLine` input, ⌘+Enter on Apple platforms and Ctrl+Enter
  elsewhere always submit and blur, with or without `submitOnEnter`. The
  platform is read from `navigator.platform`.
- The Enter `keydown` is only prevented where it has a default action to
  stop: in a `multiLine` input, or in an input that a form owns. In a
  single-line input with no form it reaches ancestors unprevented, as it
  would from a plain `<input>`. [`@acusti/dropdown`][] uses this to close
  on submit.

**Escape.** With `discardOnEscape`, Escape puts back the last committed
value (`initialValue`, or the value when the input last lost focus,
whichever is more recent) and blurs the input. If that changes the value,
`onChange` and `onChangeValue` are called with the restored value, and
`onChange` receives the Escape `keydown` event rather than a change event.
Without `discardOnEscape`, Escape only ends a `doubleClickToEdit` edit,
keeping the text, and otherwise does nothing.

**Double-click to edit.** With `doubleClickToEdit`, the input renders as
`readonly`. A double-click, or Enter while it has focus, makes it editable.
Enter or Escape blurs it, and losing focus makes it read-only again.

Your `onKeyDown` runs before this handling, and calling
`event.preventDefault()` in it doesn’t stop it.

The Enter and Escape that an IME uses to commit or cancel a composition (as
when typing Japanese, Chinese or Korean) are left to the IME, but they
still reach `onKeyDown`; skip them in your own handlers with
[`isIMEKeyEvent`](#isimekeyevent).

[`@acusti/dropdown`]:
    https://github.com/acusti/uikit/tree/main/packages/dropdown

### Multi-line inputs

A `multiLine` input is a `<textarea>`. Where the browser supports
`field-sizing: content`, `InputText` sets it inline and the browser sizes
the textarea. Elsewhere it sets an inline `height` from the textarea’s
`scrollHeight` as the text changes. `maxHeight` and `minHeight` cap that
height either way.

This message composer submits on Enter, keeps the focus, and clears the
field by setting its state:

```tsx
import InputText from '@acusti/input-text';
import { type FormEvent, useState } from 'react';

declare function sendMessage(text: string): void;

export function Composer() {
    const [message, setMessage] = useState('');

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!message.trim()) return;
        sendMessage(message);
        setMessage('');
    };

    return (
        <form onSubmit={handleSubmit}>
            <InputText
                aria-label="Message"
                initialValue={message}
                keepFocusOnSubmit
                maxHeight={200}
                multiLine
                onChangeValue={setMessage}
                submitOnEnter
            />
        </form>
    );
}
```

### Styling and labels

`InputText` ships no CSS and adds no class names. `className` and `style`
go on the `<input>` or `<textarea>`; to style multi-line inputs only,
select `textarea.your-class`. On a multi-line input, the inline
`field-sizing`, `max-height` and `min-height` described above are merged
over `style`.

It renders no label. Give it an `id` and a `<label htmlFor>`, or an
`aria-label`. Every `aria-*` attribute and `role` is passed to the element
as is.

## API Reference

### InputText

```ts
import type {
    AriaAttributes,
    AriaRole,
    ChangeEvent,
    ClipboardEvent,
    CSSProperties,
    FocusEvent,
    HTMLInputAutoCompleteAttribute,
    InputHTMLAttributes,
    JSX,
    KeyboardEvent,
    Ref,
} from 'react';

export default function InputText(props: Props): JSX.Element;

export type Props = AriaAttributes & {
    autoCapitalize?: 'characters' | 'none' | 'off' | 'sentences' | 'words';
    autoComplete?: HTMLInputAutoCompleteAttribute;
    autoFocus?: boolean;
    className?: string;
    disabled?: boolean;
    discardOnEscape?: boolean;
    doubleClickToEdit?: boolean;
    enterKeyHint?: InputHTMLAttributes<HTMLInputElement>['enterKeyHint'];
    form?: string;
    id?: string;
    initialValue?: string;
    inputMode?: InputHTMLAttributes<HTMLInputElement>['inputMode'];
    keepFocusOnSubmit?: boolean;
    list?: string;
    max?: number;
    maxHeight?: null | number | string;
    maxLength?: number;
    min?: number;
    minHeight?: null | number | string;
    minLength?: number;
    multiLine?: boolean;
    multiple?: boolean;
    name?: string;
    onBlur?: (event: FocusEvent<InputElement>) => unknown;
    onChange?: (event: ChangeEvent<InputElement>) => unknown;
    onChangeValue?: (value: string) => unknown;
    onFocus?: (event: FocusEvent<InputElement>) => unknown;
    onKeyDown?: (event: KeyboardEvent<InputElement>) => unknown;
    onKeyUp?: (event: KeyboardEvent<InputElement>) => unknown;
    onPaste?: (event: ClipboardEvent<InputElement>) => unknown;
    pattern?: string;
    placeholder?: string;
    readOnly?: boolean;
    ref?: Ref<InputElement>;
    required?: boolean;
    role?: AriaRole;
    rows?: number;
    selectTextOnFocus?: boolean;
    size?: number;
    step?: number;
    style?: CSSProperties;
    submitOnEnter?: boolean;
    tabIndex?: number;
    title?: string;
    type?:
        | 'email'
        | 'number'
        | 'password'
        | 'search'
        | 'tel'
        | 'text'
        | 'url';
};
```

The default export. `Props` is also exported:
`import InputText, { type Props } from '@acusti/input-text'`.

- `initialValue`: the value on mount, and the new value whenever it
  changes. Default `''`. See
  [Semi-controlled value](#semi-controlled-value).
- `onChangeValue`: called with the new value on each change.
- `onChange`: called with React’s change event on each change. For the one
  exception, see [Keyboard behavior](#keyboard-behavior).
- `multiLine`: render a `<textarea>` that fits its text. Default `false`.
- `rows`: the textarea’s `rows`. Default `1`; ignored without `multiLine`.
- `maxHeight`, `minHeight`: the largest and smallest height of a
  `multiLine` input. A number or numeric string is px; any other string is
  a CSS length (`8rem`, `50vh`, `calc()`, `%`), and an invalid one is
  ignored. A percentage resolves only against a parent with a definite
  height. `0`, `Infinity`, `''` and `null` set no limit, so the matching
  `style` property applies.
- `selectTextOnFocus`: select the whole value on focus. Default `false`.
- `submitOnEnter`: Enter submits the owning form and blurs. Default
  `false`. See [Keyboard behavior](#keyboard-behavior).
- `keepFocusOnSubmit`: keep the focus in the input after `submitOnEnter` or
  ⌘/Ctrl+Enter submits. Default `false`.
- `discardOnEscape`: Escape puts back the last committed value and blurs.
  Default `false`.
- `doubleClickToEdit`: start read-only and become editable on double-click
  or Enter. Default `false`.
- `readOnly`: the initial read-only state. It’s read on mount only; later
  changes to the prop are ignored. Defaults to the value of
  `doubleClickToEdit`.
- `ref`: set to the `<input>` or `<textarea>`. A ref callback may return a
  cleanup function.
- `type`: the input’s `type`. Default `'text'`.
- `max`, `min`, `step`: passed to a single-line input only.
- `onBlur`, `onFocus`, `onKeyDown`, `onKeyUp`, `onPaste`: called with the
  React event. `onBlur` and `onKeyDown` run before `InputText`’s own
  handling.
- The rest (`autoCapitalize`, `autoComplete`, `autoFocus`, `className`,
  `disabled`, `enterKeyHint`, `form`, `id`, `inputMode`, `list`,
  `maxLength`, `minLength`, `multiple`, `name`, `pattern`, `placeholder`,
  `required`, `role`, `size`, `style`, `tabIndex`, `title` and every
  `aria-*` attribute) are passed to the element as the native attribute of
  the same name.

### isIMEKeyEvent

```ts
export function isIMEKeyEvent(event: KeyboardEvent<InputElement>): boolean;
```

Returns `true` when the key of a `keydown` or `keyup` belongs to an IME
composition, such as the Enter that commits it or the arrows that move
through its candidates. It checks `event.nativeEvent.isComposing`, and on a
`keydown` also `event.keyCode === 229`. A `keyup` has no `keyCode` of 229,
and browsers set `isComposing` to `false` on the `keyup` of the key that
ended a composition, so on that `keyup` it returns `false`. A handler that
acts on `keyup`, such as on ↑/↓, can note the `code` of each `keydown` that
`isIMEKeyEvent` marks and skip the `keyup` with the same `code`.

```tsx
import InputText, {
    type InputElement,
    isIMEKeyEvent,
} from '@acusti/input-text';
import type { KeyboardEvent } from 'react';

function handleKeyDown(event: KeyboardEvent<InputElement>) {
    if (isIMEKeyEvent(event)) return;
    if (event.key === 'Enter') {
        // the user’s Enter, not the IME’s
    }
}

export const field = (
    <InputText aria-label="Title" onKeyDown={handleKeyDown} />
);
```

### Types

```ts
export type InputElement = HTMLInputElement | HTMLTextAreaElement;
```

`InputElement` is the element type of every event handler prop and of
`ref`. `Props` is shown under [InputText](#inputtext).

## Caveats

`Props` is a closed list. `value`, `defaultValue`, `onInput`, `spellCheck`
and other native attributes not listed above are type errors. `data-*`
attributes type-check and reach the element.
