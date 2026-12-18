# @acusti/use-keyboard-events

[![Open on npmx.dev](https://npmx.dev/api/registry/badge/version/@acusti/use-keyboard-events)](https://npmx.dev/package/@acusti/use-keyboard-events)
[![minzip size](https://bundlebadge.acusti.ca/minzip/@acusti/use-keyboard-events)](https://bundlebadge.acusti.ca/package/@acusti/use-keyboard-events)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/dependencies/@acusti/use-keyboard-events)](https://npmx.dev/package/@acusti/use-keyboard-events)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/downloads-month/@acusti/use-keyboard-events)](https://npmx.dev/package/@acusti/use-keyboard-events)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/updated/@acusti/use-keyboard-events)](https://npmx.dev/package/@acusti/use-keyboard-events)

`useKeyboardEvents` is a React hook that listens for keys on the whole
document and calls your handlers in priority order, so a component gets key
presses even when focus is somewhere else on the page. Use it for app-wide
shortcuts, and for menus and dialogs that need Escape or the arrow keys
while focus stays where it was. When a key only matters while an element
has focus, React’s own `onKeyDown` prop is enough.

By default your handlers skip keys that a focused text field is using, so a
shortcut doesn’t fire while someone types.

See it
[in action, with usage](https://uikit.acusti.ca/packages/use-keyboard-events/),
or try its props in the
[Storybook examples](https://uikit.acusti.ca/storybook/?path=/docs/uikit-hooks-usekeyboardevents--docs).

## Installation

```bash
npm install @acusti/use-keyboard-events
```

It needs React 19 and React DOM 19 as peer dependencies.

## Quick Start

Every key typed into a text input, textarea or contenteditable element
counts as used by it, so this example sets
`ignoreUsedKeyboardEvents: false` to let Close and Save work while the user
types.

```tsx
import useKeyboardEvents, {
    isPrimaryModifierPressed,
} from '@acusti/use-keyboard-events';

function EditorShortcuts({
    onClose,
    onSave,
}: {
    onClose: () => void;
    onSave: () => void;
}) {
    useKeyboardEvents({
        ignoreUsedKeyboardEvents: false,
        onKeyDown(event) {
            if (event.key === 'Escape') {
                onClose();
                return false; // no later handler runs for this key press
            }
            if (isPrimaryModifierPressed(event) && event.key === 's') {
                event.preventDefault(); // keep the browser’s Save dialog shut
                onSave();
            }
            return undefined;
        },
        priority: 10,
    });

    return null;
}
```

### Key Options

- **`onKeyDown?`** (`(event: KeyboardEvent) => unknown`): Called for each
  `keydown` on the document. Return `false` to stop the handlers that would
  run after it.
- **`onKeyUp?`** (`(event: KeyboardEvent) => unknown`): The same for
  `keyup`.
- **`priority?`** (number from `-50` to `50`, default `0`): Higher runs
  first; see [Priority and order](#priority-and-order).
- **`ignoreUsedKeyboardEvents?`** (`boolean`, default `true`): Skip this
  hook’s handlers when the focused field is using the key; see
  [Keys a field is using](#keys-a-field-is-using).
- **`onKeyPress?`** (`(event: KeyboardEvent) => unknown`): The same for
  `keypress`, an event browsers have deprecated; prefer `onKeyDown`.

## Usage

### Priority and order

`priority` is a number from -50 to 50. Larger values run first. Values
outside the range are clamped to it, so `100` runs as `50`. A fractional
value is rounded to the nearest whole number, so `0.5` runs as `1`, and
`NaN` runs as `0`.

Handlers with the same priority run in the order they were added. The hook
adds a handler again whenever its function, `priority` or
`ignoreUsedKeyboardEvents` changes, which moves it after its peers. An
inline function changes on every render, so when two handlers at the same
priority must run in a fixed order, give them priorities that round to
different whole numbers, or wrap them in `useCallback`.

Returning `false` from a handler stops every handler that would run after
it for that event: lower priorities, and later handlers at the same
priority. Any other return value lets the rest run. The hook doesn’t call
`stopPropagation()` or `preventDefault()` on the DOM event; call them
yourself when you need them.

### Keys a field is using

The hook checks whether the event’s target is using the key:

- In a textarea, a contenteditable element or an `<input>` whose type isn’t
  in [`NON_TEXT_INPUT_TYPES`](#non_text_input_types) (`text`, `search`,
  `number`, `date` and so on), every key counts as used, Escape and Cmd or
  Ctrl + S included.
- In an `<input>` whose type is in `NON_TEXT_INPUT_TYPES`, such as a
  checkbox or a button, only Space, Enter and the arrow keys count.
- Any other target, such as a `<select>` or the page itself, uses no keys.

While `ignoreUsedKeyboardEvents` is `true`, the default, a hook’s handlers
don’t run for a used key. Set it to `false` to get every key, then decide
key by key with
[`isEventTargetUsingKeyEvent`](#iseventtargetusingkeyevent):

```tsx
import useKeyboardEvents, {
    isEventTargetUsingKeyEvent,
    isPrimaryModifierPressed,
} from '@acusti/use-keyboard-events';

declare function deleteSelectedTodo(): void;
declare function saveTodos(): void;

function TodoShortcuts() {
    useKeyboardEvents({
        ignoreUsedKeyboardEvents: false,
        onKeyDown(event) {
            if (isPrimaryModifierPressed(event) && event.key === 's') {
                event.preventDefault();
                saveTodos();
            } else if (
                event.key === 'Backspace' &&
                !isEventTargetUsingKeyEvent(event)
            ) {
                // Backspace while editing a todo’s text deletes a letter,
                // not the todo
                deleteSelectedTodo();
            }
        },
    });

    return null;
}
```

### Iframes

Each time a component that uses the hook mounts, the hook listens on the
page’s document and on the document of every same-origin `<iframe>` in the
page at that moment, so handlers also get keys pressed inside those frames
(for example, in content rendered into a frame with a portal). It skips
cross-origin frames and doesn’t look inside a frame for frames of its own.
A frame whose document loads or reloads after the last such mount isn’t
listened to until another component that uses the hook mounts.

## API Reference

### useKeyboardEvents

```ts
type Props = {
    ignoreUsedKeyboardEvents?: boolean;
    onKeyDown?: (event: KeyboardEvent) => unknown;
    onKeyPress?: (event: KeyboardEvent) => unknown;
    onKeyUp?: (event: KeyboardEvent) => unknown;
    priority?: number;
};

export default function useKeyboardEvents(props: Props): void;
```

Each handler is registered while the component is mounted, and removed when
it unmounts or the handler changes.

- `ignoreUsedKeyboardEvents`: skip this hook’s handlers for keys the
  focused field is using. Default `true`.
- `onKeyDown`, `onKeyUp`: called with the native `KeyboardEvent`. Return
  `false` to stop the handlers that would run after this one.
- `onKeyPress`: the same for the deprecated `keypress` event.
- `priority`: a number from -50 to 50, rounded to a whole number. Default
  `0`.

### isPrimaryModifierPressed

```ts
function isPrimaryModifierPressed(event: KeyboardEvent): boolean;
```

Returns `event.metaKey` (Cmd) on Apple platforms, where
`navigator.platform` names a Mac, iPhone, iPad or iPod, and `event.ctrlKey`
everywhere else.

### isEventTargetUsingKeyEvent

```ts
const isEventTargetUsingKeyEvent: (event: KeyboardEvent) => boolean;
```

Returns `true` when the event’s target is using the key, by the rules in
[Keys a field is using](#keys-a-field-is-using). It’s the check that
`ignoreUsedKeyboardEvents` relies on.

### usesKeyEvents

```ts
const usesKeyEvents: (target: EventTarget) => boolean;
```

Returns `true` if `target` is an `<input>` of any type, a `<textarea>` or a
contenteditable element. It doesn’t look at the key or the input type.

### NON_TEXT_INPUT_TYPES

```ts
const NON_TEXT_INPUT_TYPES: readonly string[];
```

A frozen array of the `<input>` types that can’t hold typed text: `button`,
`checkbox`, `color`, `file`, `hidden`, `image`, `radio`, `range`, `reset`
and `submit`.

## Caveats

Pass each hook call its own function. Handlers are stored by function
identity. One function passed to two calls with priorities that round to
the same whole number runs once per event, and unmounting either component
removes it for both. With priorities that round to different whole numbers
it runs once for each, and unmounting one leaves it running at the other
priority without its options, so an `ignoreUsedKeyboardEvents: false` there
no longer applies.
