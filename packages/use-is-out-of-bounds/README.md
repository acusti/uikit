# @acusti/use-is-out-of-bounds

[![Open on npmx.dev](https://npmx.dev/api/registry/badge/version/@acusti/use-is-out-of-bounds)](https://npmx.dev/package/@acusti/use-is-out-of-bounds)
[![minzip size](https://bundlebadge.acusti.ca/minzip/@acusti/use-is-out-of-bounds)](https://bundlebadge.acusti.ca/package/@acusti/use-is-out-of-bounds)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/dependencies/@acusti/use-is-out-of-bounds)](https://npmx.dev/package/@acusti/use-is-out-of-bounds)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/downloads-month/@acusti/use-is-out-of-bounds)](https://npmx.dev/package/@acusti/use-is-out-of-bounds)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/updated/@acusti/use-is-out-of-bounds)](https://npmx.dev/package/@acusti/use-is-out-of-bounds)

`useIsOutOfBounds` is a React hook for placing a popover or menu: it
measures an element against its nearest clipping ancestor, or the viewport,
and tells you which way the element should open and how much room it has.
It’s in maintenance mode: still published and fixed for bugs, but no longer
developed. CSS anchor positioning replaces it: `position-try-fallbacks`
moves an anchored element to a side with room, without JavaScript, and
that’s how [@acusti/dropdown][] places its menus.

Use it only where anchor positioning isn’t an option. It reads sizes from
[@acusti/use-bounding-client-rect][], so it re-checks when the element or
its bounding box resizes, not when the page scrolls.

[@acusti/dropdown]:
    https://github.com/acusti/uikit/tree/main/packages/dropdown
[@acusti/use-bounding-client-rect]:
    https://github.com/acusti/uikit/tree/main/packages/use-bounding-client-rect

## Installation

```bash
npm install @acusti/use-is-out-of-bounds
```

It needs React 19 and React DOM 19 as peer dependencies.

## Quick Start

The hook takes the element itself, not a ref object, so keep the element in
state and pass the state setter as a callback ref.

```tsx
import useIsOutOfBounds from '@acusti/use-is-out-of-bounds';
import { useState, type ReactNode } from 'react';

function Popover({ children }: { children: ReactNode }) {
    const [element, setElement] = useState<HTMLElement | null>(null);
    const outOfBounds = useIsOutOfBounds(element);

    return (
        <div style={{ position: 'relative' }}>
            <div
                ref={setElement}
                style={{
                    position: 'absolute',
                    // bottom: true means the bottom side has too little room
                    ...(outOfBounds.bottom
                        ? { bottom: '100%' }
                        : { top: '100%' }),
                }}
            >
                {children}
            </div>
        </div>
    );
}
```

### Key Exports

- **`useIsOutOfBounds`** (default export): Takes an element and returns
  `top`, `right`, `bottom` and `left` flags saying which way to open it,
  `maxHeight` and `maxWidth` for the room it has, and `hasLayout`.

## Usage

### The bounding box

The hook measures the element against its nearest ancestor whose
`overflow-x` isn’t `visible`, since that ancestor clips it. If no ancestor
below `<body>` clips, the box is the body’s top, left and right edges, with
the bottom of the viewport as its bottom edge. The hook looks for this
ancestor again on every render.

### Reading the flags

The four flags are placement hints, not a plain report of which edges stick
out:

- While the element hasn’t overflowed vertically, `top` and `bottom` are
  both `false`.
- Once it has, exactly one of them is `true` in every later result for that
  element. It names the side that lacks room: `bottom: true` means open
  upward, `top: true` means open downward.
- `left` and `right` work the same way: `right: true` means open toward the
  left, `left: true` means open toward the right.

To decide, the hook reads the element’s computed `top` and `bottom` (or
`left` and `right`) to tell which way it opens now. It counts as opening
upward when its computed `top` is negative and its computed `bottom` is
under half its height, or when `top` isn’t a length but `bottom` is. When
it overflows the side it opens toward, the hook suggests the other side
only if the overflow is more than 10 px, the other side has more than 40 px
more room, and the element would overflow the other side by no more than
three quarters as much. Otherwise the flags say to stay where it is.
Because a flag stays set until this check turns it over, the result doesn’t
flip back as soon as the moved element seems to fit where it was.

`maxHeight` is the distance from the element’s top edge to the bottom of
the box, or, when the result says to open upward, from the top of the box
to the element’s bottom edge. `maxWidth` works the same way across. Both
are measured from where the element is now.

### When it updates

Until the element has been measured, the result has `hasLayout: false`,
every flag `false` and both maximums `null`. When the element is measured
but its bounding box can’t be (for example, the element isn’t in the
document), `hasLayout` is `true` and the rest stay the same.

The sizes come from `useBoundingClientRect`, so a new result is only sure
to come after the element or its bounding box resizes. Scrolling, or moving
the element without resizing anything, doesn’t trigger one.

## API Reference

### useIsOutOfBounds

```ts
type OutOfBounds = {
    bottom: boolean;
    hasLayout: boolean;
    left: boolean;
    maxHeight: null | number;
    maxWidth: null | number;
    right: boolean;
    top: boolean;
};

const useIsOutOfBounds: (element?: HTMLElement | null) => OutOfBounds;
```

The default export.

- `element`: the element to place. Pass `null` or `undefined` while there
  isn’t one.
- `top`, `bottom`, `left`, `right`: the placement hints described in
  [Reading the flags](#reading-the-flags).
- `maxHeight`, `maxWidth`: the room in pixels in the direction the result
  says to open, or `null` before measuring.
- `hasLayout`: `true` once the element has been measured.
