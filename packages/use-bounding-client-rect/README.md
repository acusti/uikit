# @acusti/use-bounding-client-rect

[![Open on npmx.dev](https://npmx.dev/api/registry/badge/version/@acusti/use-bounding-client-rect)](https://npmx.dev/package/@acusti/use-bounding-client-rect)
[![minzip size](https://bundlebadge.acusti.ca/minzip/@acusti/use-bounding-client-rect)](https://bundlebadge.acusti.ca/package/@acusti/use-bounding-client-rect)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/dependencies/@acusti/use-bounding-client-rect)](https://npmx.dev/package/@acusti/use-bounding-client-rect)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/downloads-month/@acusti/use-bounding-client-rect)](https://npmx.dev/package/@acusti/use-bounding-client-rect)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/updated/@acusti/use-bounding-client-rect)](https://npmx.dev/package/@acusti/use-bounding-client-rect)

`useBoundingClientRect` is a React hook that returns an element’s `top`,
`right`, `bottom` and `left` from `getBoundingClientRect()` and re-renders
your component when the element resizes. It’s in maintenance mode: still
published and fixed for bugs, but no longer developed. It was built to
place popovers next to the elements they belong to, which CSS anchor
positioning now does without JavaScript. It’s kept for code that already
uses it, and as the measuring layer of [@acusti/use-is-out-of-bounds][].

It watches size, not position: scrolling or moving the element doesn’t
update the result. If you only need an element’s size, a `ResizeObserver`
of your own or a CSS container query is simpler.

[@acusti/use-is-out-of-bounds]:
    https://github.com/acusti/uikit/tree/main/packages/use-is-out-of-bounds

## Installation

```bash
npm install @acusti/use-bounding-client-rect
```

It needs React 19 and React DOM 19 as peer dependencies.

## Quick Start

The hook takes the element itself, not a ref object, so keep the element in
state and pass the state setter as a callback ref.

```tsx
import useBoundingClientRect from '@acusti/use-bounding-client-rect';
import { useState } from 'react';

function ResizableNote() {
    const [element, setElement] = useState<HTMLTextAreaElement | null>(
        null,
    );
    const rect = useBoundingClientRect(element);
    const width = rect.left === undefined ? null : rect.right - rect.left;

    return (
        <label>
            <textarea ref={setElement} style={{ resize: 'horizontal' }} />
            {width === null ? null : (
                <span>{Math.round(width)} px wide</span>
            )}
        </label>
    );
}
```

### Key Exports

- **`useBoundingClientRect`** (default export): Takes an element and
  returns its `top`, `right`, `bottom` and `left` in viewport pixels, or
  all four as `undefined` until it has been measured.

## Usage

### When it measures

The hook measures an element during the first render that receives it, so
that render already has numbers unless the element has no layout yet. After
that, a `ResizeObserver` triggers a new measurement when the element
resizes, at most once per animation frame. Your component re-renders only
when one of the four values changes, and the returned object keeps its
identity until then, so it’s safe to use as an effect dependency.

A resize is the only change it is sure to pick up. Scrolling, or a change
in position without a change in size, leaves `top` and `left` where they
were until the next resize. Re-rendering may re-measure too, but don’t rely
on it.

If the element has no width and no height when it’s measured, the hook
tries again on each of the next 10 animation frames, then waits for the
element to resize.

### Sharing

Every hook call that receives the same element shares one measurement, and
the package uses a single `ResizeObserver` for all elements. Where
`ResizeObserver` doesn’t exist, the hook still measures each element but
doesn’t update when it resizes.

## API Reference

### useBoundingClientRect

```ts
type EmptyRect = {
    bottom: undefined;
    left: undefined;
    right: undefined;
    top: undefined;
};
type Rect = { bottom: number; left: number; right: number; top: number };

export default function useBoundingClientRect(
    element?: HTMLElement | null,
): EmptyRect | Rect;
```

- `element`: the element to measure. Pass `null` or `undefined` while there
  isn’t one.
- Returns a `Rect` in viewport pixels, the same numbers
  `getBoundingClientRect()` gives for those four edges. It has no `width`,
  `height`, `x` or `y`; use `right - left` and `bottom - top`. Before the
  element is measured, or with no element, it returns an `EmptyRect`, so
  checking one property for `undefined` narrows the type.
