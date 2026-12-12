# @acusti/css-value-input

[![Open on npmx.dev](https://npmx.dev/api/registry/badge/version/@acusti/css-value-input)](https://npmx.dev/package/@acusti/css-value-input)
[![minzip size](https://bundlebadge.acusti.ca/minzip/@acusti/css-value-input)](https://bundlebadge.acusti.ca/package/@acusti/css-value-input)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/dependencies/@acusti/css-value-input)](https://npmx.dev/package/@acusti/css-value-input)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/downloads-month/@acusti/css-value-input)](https://npmx.dev/package/@acusti/css-value-input)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/updated/@acusti/css-value-input)](https://npmx.dev/package/@acusti/css-value-input)

`CSSValueInput` is a React text input for one CSS value of a given type: a
length, angle, time, percentage or integer. It adds a unit to a bare
number, keeps the unit already in use, clamps to `min` and `max`, steps the
value with ↑/↓, and reports the result through `onSubmitValue` when the
user commits it. It suits property panels in design tools, where values are
typed or nudged with the arrow keys.

It’s built on [`@acusti/input-text`][] and [`@acusti/css-values`][]. To
parse or format CSS values outside React, css-values works on its own.

See it
[in action, with usage](https://uikit.acusti.ca/packages/css-value-input/),
or try its props in the
[Storybook examples](https://uikit.acusti.ca/storybook/?path=/docs/uikit-controls-CSSValueInput--docs).

[`@acusti/css-values`]:
    https://github.com/acusti/uikit/tree/main/packages/css-values
[`@acusti/input-text`]:
    https://github.com/acusti/uikit/tree/main/packages/input-text

## Installation

```bash
npm install @acusti/css-value-input
```

It needs `react` and `react-dom` `^19` as peer dependencies.

## Quick Start

The input keeps its own text: `value` sets it, and `onSubmitValue` reports
each value the user commits.

```tsx
import CSSValueInput from '@acusti/css-value-input';

type WidthFieldProps = {
    onWidthChange: (width: string) => void;
    width: string;
};

export function WidthField({ onWidthChange, width }: WidthFieldProps) {
    return (
        <CSSValueInput
            cssValueType="length"
            label="Width"
            max={1000}
            min={0}
            onSubmitValue={onWidthChange}
            value={width}
        />
    );
}
```

### Key Props

- **`value?`** (`string`): Sets the input’s text on mount and replaces it
  each time it changes. See [How the value works](#how-the-value-works).
- **`onSubmitValue`** (`(value: string) => unknown`): Called on blur,
  unless the text is turned away, and on releasing ↑/↓, even if the value
  didn’t change. See
  [When onSubmitValue is called](#when-onsubmitvalue-is-called).
- **`cssValueType?`**
  (`'length' | 'angle' | 'time' | 'percent' | 'integer'`, default
  `'length'`): Which units are recognized, and the default unit.
- **`unit?`** (`string`, default by type): The unit for a bare number when
  the last submitted value has none; `''` keeps numbers unitless.
- **`min?`** (`number`): The lowest number allowed, applied on blur and
  when stepping.
- **`max?`** (`number`): The highest number allowed, applied on blur and
  when stepping.
- **`step?`** (`number`, default `1`): The amount ↑/↓ add or subtract;
  Shift multiplies it by 10.
- **`validator?`** (`RegExp` or `(value: string) => boolean`): Accepts text
  that isn’t a number, such as `auto`.

## Usage

### How the value works

`value` is semi-controlled. It sets the input’s text on mount and replaces
it each time `value` changes to something new. In between, the text is the
user’s: a re-render with the same `value` leaves it alone, so you don’t
need to keep each submitted value in state and pass it back. To set the
input from elsewhere, pass a new `value`. Passing the same `value` again
doesn’t undo what the user typed.

Passing each submitted value back does change one thing: values stepped
with ↑/↓ then count as committed, so Escape keeps them (see
[Keyboard behavior](#keyboard-behavior)).

### When onSubmitValue is called

- **On blur**, whether or not the value changed: from Tab, clicking away,
  Enter or Escape. The text is normalized first (see
  [Numbers and units](#numbers-and-units)). An empty input submits `''`
  unless `allowEmpty` is `false`. Escape discards the text before it blurs
  the input, so it submits the value the input had, not what was typed.
- **On the `keyup` of ↑ or ↓**, with the input’s text as it is. This skips
  normalization and `validator`, so text that isn’t a number, such as
  `abc`, is submitted unchanged.

Text that isn’t a number and that `validator` doesn’t accept is not
submitted on blur: the input goes back to the last submitted value. With no
`validator`, all such text is turned away. Because `onSubmitValue` is
called even when nothing changed, compare with your state if you only want
changes.

### Numbers and units

On blur, text that starts with a number (as read by `getValueAsNumber`,
which defaults to `parseFloat`) is normalized:

- A unit that `cssValueType` recognizes is kept: `3em` stays `3em`.
- A bare number gets the unit of the last submitted value, or `unit` if
  that has none: after `2rem`, typing `3` gives `3rem`.
- A unit that the type doesn’t recognize is replaced, not rejected: in a
  length input, `5deg` becomes `5px` and `50dvh` becomes `50vh`. The
  recognized units are listed in [`@acusti/css-values`][].
- The number is clamped to `min` and `max`, keeping its unit.
- With `cssValueType="integer"`, the number is rounded down with
  `Math.floor` (`-2.5` becomes `-3`) and any unit is dropped.

`validator` is only consulted for text that doesn’t start with a number, so
a validator can’t turn away `10abc`, which becomes `10px`.

### Keyboard behavior

- **↑/↓** add or subtract `step` (Shift: 10 × `step`), clamp to `min` and
  `max`, and keep the unit. The result is rounded to 5 decimal places, or
  down to a whole number for `integer`. Text that isn’t a number isn’t
  stepped. With the input empty, they step from `placeholder`, or from 0 if
  there’s none: with `placeholder="100px"`, ↑ gives `101px`.
- **Enter** submits the form that owns the input, if any, and then blurs
  the input, which calls `onSubmitValue`. The form is submitted first, so
  its `submit` handler reads the text as typed (`5`, not `5px`); use
  `onSubmitValue` for the normalized value.
- **Escape** discards the edit: it puts back the committed value (`value`,
  or the text when the input last lost focus, whichever is more recent),
  then blurs the input, which calls `onSubmitValue` with that value. ↑/↓
  submit without blurring, so Escape discards steps too: from `10px`, ↑ ↑
  Escape submits `11px`, `12px`, then `10px`. If you pass each submitted
  value back as `value`, the steps are committed and Escape keeps `12px`.
- The text is selected when the input gets focus.

↑/↓ that an IME uses to move through its candidates are left to the IME.
Your own `onKeyDown` and `onKeyUp` still receive them. Skip them with
[`isIMEKeyEvent`][] from `@acusti/input-text`, which can return `false` on
the `keyup` of a key that ended a composition; to skip that `keyup` too,
note the `code` of each `keydown` it marks and skip the `keyup` with the
same `code`.

[`isIMEKeyEvent`]:
    https://github.com/acusti/uikit/tree/main/packages/input-text#isimekeyevent

### Unitless numbers

`unit=""` keeps bare numbers bare, as `line-height` wants. A typed unit is
still kept.

```tsx
import CSSValueInput from '@acusti/css-value-input';
import { useState } from 'react';

export function LineHeightField() {
    const [lineHeight, setLineHeight] = useState('1.4');

    return (
        <CSSValueInput
            label="Line height"
            min={0}
            onSubmitValue={setLineHeight}
            step={0.1}
            unit=""
            value={lineHeight}
        />
    );
}
```

### Keywords and CSS functions

```tsx
import CSSValueInput from '@acusti/css-value-input';
import { useState } from 'react';

const isWidthKeyword = (value: string) =>
    value === 'auto' || /^calc\(.+\)$/.test(value);

export function WidthField() {
    const [width, setWidth] = useState('auto');

    return (
        <CSSValueInput
            label="Width"
            onSubmitValue={setWidth}
            validator={isWidthKeyword}
            value={width}
        />
    );
}
```

`auto` and `calc(100% - 2rem)` are submitted as typed; other text that
isn’t a number, such as `fit-content`, is turned away.

### Integers

```tsx
import CSSValueInput from '@acusti/css-value-input';
import { useState } from 'react';

export function ZIndexField() {
    const [zIndex, setZIndex] = useState('auto');

    return (
        <CSSValueInput
            cssValueType="integer"
            label="Layer"
            max={999}
            min={-999}
            onSubmitValue={setZIndex}
            validator={/^auto$/}
            value={zIndex}
        />
    );
}
```

`4.7` is submitted as `4`, and `2000` as `999`.

### Markup and styling

The package ships no CSS. It renders:

```html
<label class="cssvalueinput {className} disabled" title="{title}">
    <div class="cssvalueinput-icon">{icon}</div>
    <div class="cssvalueinput-label">
        <p class="cssvalueinput-label-text">{label}</p>
    </div>
    <div class="cssvalueinput-value">
        <input type="text" />
    </div>
</label>
```

The `disabled` class is there only when `disabled` is set, and the icon and
label elements only when `icon` and `label` are. The wrapping `<label>`
names the input with the `label` text (and any text in `icon`), or with
`title` when there’s no `label`. Every `aria-*` attribute and `role` is
passed to the `<input>`, not the `<label>`, and an `aria-label` there takes
precedence over that name.

## API Reference

### CSSValueInput

```ts
import type { CSSValueType } from '@acusti/css-values';
import type { InputElement } from '@acusti/input-text';
import type {
    AriaAttributes,
    AriaRole,
    ChangeEvent,
    FocusEvent,
    JSX,
    KeyboardEvent,
    ReactNode,
    Ref,
} from 'react';

export default function CSSValueInput(props: Props): JSX.Element;

export type Props = AriaAttributes & {
    allowEmpty?: boolean;
    className?: string;
    cssValueType?: CSSValueType;
    disabled?: boolean;
    getValueAsNumber?: (value: number | string) => number;
    icon?: ReactNode;
    label?: string;
    max?: number;
    min?: number;
    name?: string;
    onBlur?: (event: FocusEvent<InputElement>) => unknown;
    onChange?: (event: ChangeEvent<InputElement>) => unknown;
    onFocus?: (event: FocusEvent<InputElement>) => unknown;
    onKeyDown?: (event: KeyboardEvent<InputElement>) => unknown;
    onKeyUp?: (event: KeyboardEvent<InputElement>) => unknown;
    onSubmitValue: (value: string) => unknown;
    placeholder?: string;
    ref?: Ref<HTMLInputElement>;
    role?: AriaRole;
    step?: number;
    tabIndex?: number;
    title?: string;
    unit?: string;
    validator?: ((value: string) => boolean) | RegExp;
    value?: string;
};
```

- `onSubmitValue`: called with the value the user commits. See
  [When onSubmitValue is called](#when-onsubmitvalue-is-called).
- `value`: sets the input’s text. See
  [How the value works](#how-the-value-works).
- `cssValueType`: `'length'`, `'angle'`, `'time'`, `'percent'` or
  `'integer'`. Default `'length'`.
- `unit`: the unit for a bare number when the last submitted value has
  none. Defaults by type: `px`, `deg`, `s`, `%`, and none for `integer`.
  `''` keeps numbers unitless.
- `min`, `max`: clamp the value on blur and when stepping.
- `step`: the amount ↑/↓ add or subtract. Default `1`.
- `validator`: a `RegExp` or function that accepts text that isn’t a
  number. It receives the trimmed text.
- `allowEmpty`: let the user submit an empty input as `''`. Default `true`.
  With `false`, an empty input is treated like other text that isn’t a
  number.
- `getValueAsNumber`: reads the number in the text, to decide whether it’s
  a number and to clamp and step it. Default `parseFloat`.
- `placeholder`: the input’s placeholder, and where ↑/↓ start from when the
  input is empty.
- `label`, `icon`, `title`, `className`: see
  [Markup and styling](#markup-and-styling).
- `disabled`: disables the input and adds the `disabled` class.
- `name`, `tabIndex`, `role`, `aria-*`: passed to the `<input>`.
- `ref`: set to the `<input>`.
- `onChange`: called with React’s change event on each edit. When Escape
  puts back a different value, it receives the `keydown` event instead.
- `onBlur`, `onFocus`, `onKeyDown`, `onKeyUp`: called with the React event,
  before the component’s own handling. Their events are typed with
  `InputElement` from `@acusti/input-text`
  (`HTMLInputElement | HTMLTextAreaElement`); to type a handler on its own,
  use `NonNullable<Props['onBlur']>`.

## Caveats

The input is `type="text"` with no `inputmode`, so phones show a full text
keyboard.
