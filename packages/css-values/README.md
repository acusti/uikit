# @acusti/css-values

[![Open on npmx.dev](https://npmx.dev/api/registry/badge/version/@acusti/css-values)](https://npmx.dev/package/@acusti/css-values)
[![minzip size](https://bundlebadge.acusti.ca/minzip/@acusti/css-values)](https://bundlebadge.acusti.ca/package/@acusti/css-values)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/dependencies/@acusti/css-values)](https://npmx.dev/package/@acusti/css-values)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/downloads-month/@acusti/css-values)](https://npmx.dev/package/@acusti/css-values)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/updated/@acusti/css-values)](https://npmx.dev/package/@acusti/css-values)

`@acusti/css-values` reads the number and unit of a CSS value such as
`'1.5rem'` or `'250ms'`, and adds a default unit to a bare number. Use it
to tidy a value someone typed into a style field before you store or apply
it, or to turn a CSS duration into milliseconds for a JavaScript timer. It
runs anywhere JavaScript does and has no dependencies.

It knows a fixed list of units for each of five value types, and it neither
validates values nor converts between units: a unit it doesn’t know is
[replaced](#units-outside-the-list-are-replaced), not rejected. For a text
input built on it that steps values with the arrow keys, see
[@acusti/css-value-input](https://npmx.dev/package/@acusti/css-value-input).

## Installation

```bash
npm install @acusti/css-values
```

## Quick Start

```ts
import {
    getCSSValueAsNumber,
    getCSSValueWithUnit,
    getMillisecondsFromCSSValue,
    getUnitFromCSSValue,
} from '@acusti/css-values';

getCSSValueWithUnit({ cssValueType: 'length', value: 16 }); // '16px'
getCSSValueWithUnit({ cssValueType: 'length', value: ' 2rem ' }); // '2rem'
getUnitFromCSSValue({ cssValueType: 'angle', value: '0.25turn' }); // 'turn'
getCSSValueAsNumber('1.5rem'); // 1.5
getMillisecondsFromCSSValue('0.25s'); // 250
```

### Key Exports

- **`getCSSValueWithUnit`** (`(payload: Payload) => string`): The number in
  `value` followed by its unit if the type recognizes it, or else the
  type’s default unit.
- **`getUnitFromCSSValue`** (`(payload: Payload) => string`): The unit at
  the end of `value` if the type recognizes it, or else `defaultUnit`.
- **`getCSSValueAsNumber`** (`(value: number | string) => number`): The
  number at the start of `value`, or `NaN`.
- **`getMillisecondsFromCSSValue`** (`(value: number | string) => number`):
  A duration in `s` or `ms` as milliseconds; a number is taken to be in
  milliseconds already.
- **`CSSValueType`**
  (`'angle' | 'integer' | 'length' | 'percent' | 'time'`): The
  `cssValueType` that picks which units are recognized; see
  [Recognized units](#recognized-units).

## Usage

### Recognized units

| `cssValueType` | Recognized units                                                               | Default unit |
| -------------- | ------------------------------------------------------------------------------ | ------------ |
| `'length'`     | `px` `em` `rem` `ch` `ex` `vh` `vw` `vmin` `vmax` `cm` `mm` `in` `pc` `pt` `%` | `px`         |
| `'angle'`      | `deg` `grad` `rad` `turn`                                                      | `deg`        |
| `'time'`       | `s` `ms`                                                                       | `s`          |
| `'percent'`    | `%`                                                                            | `%`          |
| `'integer'`    | none                                                                           | `''`         |

Units are matched at the end of the value, in any case, and come back as
written: `'10PX'` stays `'10PX'`. Newer CSS units such as `Q`, `lh`, `vi`,
`svh` and `cqw` aren’t on the list.

### Units outside the list are replaced

`getCSSValueWithUnit` and `getUnitFromCSSValue` don’t check that a unit
belongs to the type. A unit the type doesn’t recognize is replaced by the
default unit, and because only the end of the value is matched, a newer
unit that ends in a recognized one is cut down to it:

```ts
import { getCSSValueWithUnit } from '@acusti/css-values';

getCSSValueWithUnit({ cssValueType: 'length', value: '5deg' }); // '5px'
getCSSValueWithUnit({ cssValueType: 'length', value: '2Q' }); // '2px'
getCSSValueWithUnit({ cssValueType: 'length', value: '10dvh' }); // '10vh'
getCSSValueWithUnit({ cssValueType: 'time', value: '2px' }); // '2s'
getCSSValueWithUnit({ cssValueType: 'integer', value: '3px' }); // '3'
```

If your app should accept only certain units, check the text yourself
before you pass it in. A value with no number at the start, such as
`'auto'` or `'calc(1rem + 2px)'`, comes back trimmed but otherwise as it
was.

### Durations for timers

`getMillisecondsFromCSSValue` reads a string only when it ends in `s` or
`ms`, so a bare numeric string gives `0`. A number is returned as it is, as
milliseconds, even though the `time` type’s default unit is seconds:

```ts
import { getMillisecondsFromCSSValue } from '@acusti/css-values';

getMillisecondsFromCSSValue('1.5s'); // 1500
getMillisecondsFromCSSValue('150ms'); // 150
getMillisecondsFromCSSValue(1.5); // 1.5
getMillisecondsFromCSSValue('1.5'); // 0
getMillisecondsFromCSSValue('auto'); // 0
```

## API Reference

### getCSSValueWithUnit

```ts
const getCSSValueWithUnit: (payload: Payload) => string;
```

Reads the number at the start of `payload.value` with `parseFloat` and
returns it followed by `getUnitFromCSSValue(payload)`. The number is
written the way JavaScript writes it, so `'.5em'` gives `'0.5em'` and
`'1e3px'` gives `'1000px'`. If `value` has no number at the start, it’s
returned as a trimmed string. The `integer` type doesn’t round:
`{ cssValueType: 'integer', value: 3.7 }` gives `'3.7'`.

### getUnitFromCSSValue

```ts
const getUnitFromCSSValue: (payload: Payload) => string;
```

For a string `value` that ends in one of the units the type recognizes
(trailing spaces allowed), returns that unit as written. Otherwise,
including for every number, returns `payload.defaultUnit`, which defaults
to the type’s entry in
[`DEFAULT_UNIT_BY_CSS_VALUE_TYPE`](#default_unit_by_css_value_type).
`defaultUnit` isn’t checked against the list, so
`{ cssValueType: 'length', defaultUnit: 'svh', value: 10 }` gives `'svh'`
here and `'10svh'` from `getCSSValueWithUnit`.

### getCSSValueAsNumber

```ts
const getCSSValueAsNumber: (value: number | string) => number;
```

Returns a number unchanged, and calls `parseFloat` on a string: `'24px'`
gives `24`, and `'auto'` gives `NaN`.

### getMillisecondsFromCSSValue

```ts
const getMillisecondsFromCSSValue: (value: number | string) => number;
```

Returns a string that ends in `s` as its number times 1000, and one that
ends in `ms` as its number, in any case. Returns a number unchanged.
Returns `0` for `0`, `''`, a string with any other ending, and a string
with no number at the start. See
[Durations for timers](#durations-for-timers).

### roundToPrecision

```ts
const roundToPrecision: (value: number, precision: number) => number;
```

Rounds `value` to `precision` decimal places with
`parseFloat(value.toFixed(precision))`: `roundToPrecision(3.14159, 2)`
gives `3.14`. `toFixed` works on the number’s binary value, so a decimal
that isn’t stored exactly can round down: `roundToPrecision(1.005, 2)`
gives `1`.

### DEFAULT_UNIT_BY_CSS_VALUE_TYPE

```ts
const DEFAULT_UNIT_BY_CSS_VALUE_TYPE: Readonly<{
    angle: 'deg';
    integer: '';
    length: 'px';
    percent: '%';
    time: 's';
}>;
```

The default unit for each type, as listed in
[Recognized units](#recognized-units). The object is frozen.

### DEFAULT_CSS_VALUE_TYPE

```ts
const DEFAULT_CSS_VALUE_TYPE: CSSValueType;
```

`'length'`. None of the functions here use it; it’s there for code that
needs a default type, such as `@acusti/css-value-input`.

### Types

```ts
type CSSValueType = 'angle' | 'integer' | 'length' | 'percent' | 'time';

type Payload = {
    cssValueType: CSSValueType;
    defaultUnit?: string;
    value: number | string;
};
```

Both are exported as types:
`import type { CSSValueType, Payload } from '@acusti/css-values'`.

- `cssValueType`: which units to recognize; see
  [Recognized units](#recognized-units).
- `defaultUnit`: the unit to use when `value` is a number or ends in no
  recognized unit. Defaults to the type’s default unit.
- `value`: a number, or a CSS value as a string.
