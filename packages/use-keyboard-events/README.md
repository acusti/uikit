# @acusti/use-keyboard-events

[![Open on npmx.dev](https://npmx.dev/api/registry/badge/version/@acusti/use-keyboard-events)](https://npmx.dev/package/@acusti/use-keyboard-events)
[![minzip size](https://bundlebadge.acusti.ca/minzip/@acusti/use-keyboard-events)](https://bundlebadge.acusti.ca/package/@acusti/use-keyboard-events)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/dependencies/@acusti/use-keyboard-events)](https://npmx.dev/package/@acusti/use-keyboard-events)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/downloads-month/@acusti/use-keyboard-events)](https://npmx.dev/package/@acusti/use-keyboard-events)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/updated/@acusti/use-keyboard-events)](https://npmx.dev/package/@acusti/use-keyboard-events)

`useKeyboardEvents` is a React hook for document-level keyboard handlers
layered by priority, with automatic handling of focused text inputs and
direct-child same-origin iframes whose documents are available when a using
component mounts.

## Installation

```bash
npm install @acusti/use-keyboard-events
# or
yarn add @acusti/use-keyboard-events
```

## Quick Start

```tsx
import useKeyboardEvents from '@acusti/use-keyboard-events';

function Shortcuts({
    onSave,
    onClose,
}: {
    onSave: () => void;
    onClose: () => void;
}) {
    useKeyboardEvents({
        onKeyDown(event) {
            if (event.key === 'Escape') {
                onClose();
                return false; // stop lower-priority handlers
            }
            if ((event.metaKey || event.ctrlKey) && event.key === 's') {
                event.preventDefault();
                onSave();
            }
        },
        priority: 10,
    });

    return null;
}
```

### Key Options

- **`onKeyDown`** (`(event: KeyboardEvent) => unknown`): Listener called on
  document `keydown` events; return `false` to prevent lower-priority
  handlers from running.
- **`onKeyPress`** (`(event: KeyboardEvent) => unknown`): Listener called
  on document `keypress` events; return `false` to prevent lower-priority
  handlers from running.
- **`onKeyUp`** (`(event: KeyboardEvent) => unknown`): Listener called on
  document `keyup` events; return `false` to stop propagation to lower
  priorities.
- **`priority`** (`number`, default `0`): Layer priority between `-50` and
  `50`; higher numbers run first.
- **`ignoreUsedKeyboardEvents`** (`boolean`, default `true`): Skips calling
  your handlers when focus is in an input, textarea, or contenteditable
  element that uses the key event.

## API Reference

The hook takes the following payload:

```ts
{
    ignoreUsedKeyboardEvents?: boolean;
    onKeyDown?: (event: KeyboardEvent) => unknown;
    onKeyPress?: (event: KeyboardEvent) => unknown;
    onKeyUp?: (event: KeyboardEvent) => unknown;
    priority?: number;
}
```

The hook uses [keyboard event] listeners on the document to trigger the
onKey(Down|Press|Up) functions in order to ensure that all key events are
captured regardless of whether there is currently a focused element in the
DOM (i.e. `document.activeElement` is set). This solves the problem where
keyboard event handlers attached via React’s `onKey(Down|Press|Up)` props
miss any keyboard events that occur when the target element and its
descendants aren’t focused.

[keyboard event]:
    https://developer.mozilla.org/en-US/docs/Web/API/KeyboardEvent

The hook listens in the document of each same-origin `<iframe>` that is a
direct child of the page (it doesn’t extend to grandchildren), so your
handlers are called for keys pressed while focus is inside one, such as in
content rendered into a frame with a portal. A frame’s document is picked
up when a component that uses the hook mounts, so a document that loads
after the last such mount isn’t listened to until the next.

In addition to keyboard event handlers, you can pass the boolean prop
`ignoreUsedKeyboardEvents`, which defaults to `true`. If the prop is true,
the keyboard event target is an input, textarea, or contenteditable
element, and the keyboard event is usable by the element, your keyboard
event listeners will not be triggered. This makes it trivial to avoid
erroneously handling keyboard shortcuts when the keyboard event is intended
by the user to apply to the currently focused text editing UI. For example:
you have a “todo” application that has a delete key handler for deleting
the currently selected todo item when. If editing the text of a todo item
also means the todo item is selected, a keydown handler that deletes the
todo item would be triggered when the user is editing the text of the todo
item and hits the delete key. If you use this package and
`ignoreUsedKeyboardEvents` is true (it defaults to true), the hook will not
trigger your handler if the target of the keyboard event is using it for
input.

The hook exposes two more methods for controlling how events are handled:
first, you can pass `priority`, which can be any number between -50 and 50.
A higher number means a higher priority, and handlers will be executed in
order from highest priority to lowest priority. In addition, you can return
boolean `false` from your handler to indicate that no other handler should
be triggered for this same event (akin to calling
`event.stopPropagation()`).
