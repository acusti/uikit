# @acusti/date-picker

[![Open on npmx.dev](https://npmx.dev/api/registry/badge/version/@acusti/date-picker)](https://npmx.dev/package/@acusti/date-picker)
[![minzip size](https://bundlebadge.acusti.ca/minzip/@acusti/date-picker)](https://bundlebadge.acusti.ca/package/@acusti/date-picker)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/dependencies/@acusti/date-picker)](https://npmx.dev/package/@acusti/date-picker)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/downloads-month/@acusti/date-picker)](https://npmx.dev/package/@acusti/date-picker)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/updated/@acusti/date-picker)](https://npmx.dev/package/@acusti/date-picker)

`DatePicker` is a React component that shows a month grid for picking one
date or a range of dates, one month at a time or two side by side. The
package also exports `MonthCalendar`, the one-month grid it’s built from,
and helpers for the month numbers both of them use. Month and day names
come from `Intl` in any locale, and its styles are included.

Use it where the calendar should be on screen, such as in a booking form or
in a popover you open from your own button. It has no text field or popover
of its own; if a plain date field is enough, the native
`<input type="date">` is simpler. Requires at least React 19 to handle
rendering its styles correctly.

See it
[in action, with usage](https://uikit.acusti.ca/packages/date-picker/), or
try its props in the
[Storybook examples](https://uikit.acusti.ca/storybook/?path=/docs/uikit-controls-datepicker-datepicker--docs),
which include a
[booking range](https://uikit.acusti.ca/storybook/?path=/story/uikit-controls-datepicker-datepicker--booking-system-date-range),
an
[event scheduler](https://uikit.acusti.ca/storybook/?path=/story/uikit-controls-datepicker-datepicker--event-scheduler),
a
[birthday picker](https://uikit.acusti.ca/storybook/?path=/story/uikit-controls-datepicker-datepicker--birthday-picker)
and a
[one- or two-month picker](https://uikit.acusti.ca/storybook/?path=/story/uikit-controls-datepicker-datepicker--flexible-date-picker).

## Installation

```bash
npm install @acusti/date-picker
```

It needs `react` and `react-dom` 19 (`^19`) as peer dependencies.

## Quick Start

```tsx
import { DatePicker } from '@acusti/date-picker';
import { useState } from 'react';

export function TripDates() {
    const [trip, setTrip] = useState({ end: '', start: '' });

    return (
        <>
            <DatePicker
                isRange
                isTwoUp
                onChange={({ dateEnd, dateStart }) =>
                    setTrip({ end: dateEnd ?? '', start: dateStart })
                }
            />
            {trip.end ? (
                <p>
                    {new Date(trip.start).toLocaleDateString()} to{' '}
                    {new Date(trip.end).toLocaleDateString()}
                </p>
            ) : null}
        </>
    );
}
```

### Key Props

- **`onChange`**
  (`(payload: { dateEnd?: null | string; dateStart: string }) => void`):
  Called on each click on a day; see
  [What onChange reports](#what-onchange-reports).
- **`isRange?`** (`boolean`, default `defaultDateEnd != null`): Pick a
  start and an end date rather than one date.
- **`isTwoUp?`** (`boolean`, default `false`): Show two months side by
  side.
- **`defaultDateStart?`** (`Date | null | number | string`): The date (or
  range start) selected when the picker mounts.
- **`defaultDateEnd?`** (`Date | null | number | string`): The range end
  selected when the picker mounts.
- **`monthLimitFirst?`** (`number`): The earliest
  [month number](#api-reference) the picker can go to.
- **`monthLimitLast?`** (`number`): The latest month number the picker can
  show.
- **`locale?`** (`string`, default `'en-US'`): The BCP 47 tag to name
  months and days in; see [Localization](#localization).

## Usage

### State and resetting

`DatePicker` is uncontrolled: it keeps the selection itself, and reads
`defaultDateStart`, `defaultDateEnd` and `initialMonth` only when it
mounts. To clear it or to show other dates, change its `key` so React
mounts a new one with the new defaults:

```tsx
import { DatePicker } from '@acusti/date-picker';
import { useState } from 'react';

type Range = { dateEnd?: null | string; dateStart: string };

function getLastWeek(): Range {
    const end = new Date();
    end.setHours(0, 0, 0, 0);
    const start = new Date(end);
    start.setDate(end.getDate() - 6);
    return { dateEnd: end.toISOString(), dateStart: start.toISOString() };
}

export function ReportRange() {
    const [range, setRange] = useState(getLastWeek);
    const [pickerKey, setPickerKey] = useState(0);

    const showLastWeek = () => {
        setRange(getLastWeek());
        setPickerKey((key) => key + 1);
    };

    return (
        <>
            <DatePicker
                defaultDateEnd={range.dateEnd}
                defaultDateStart={range.dateStart}
                isRange
                key={pickerKey}
                onChange={setRange}
                showEndInitially
            />
            <button onClick={showLastWeek} type="button">
                Last 7 days
            </button>
        </>
    );
}
```

Pass `isRange` yourself whenever you pass `defaultDateEnd`: without it, any
`defaultDateEnd` other than `null` or `undefined`, even `''`, turns on
range mode.

### What onChange reports

- **A day that’s clicked** comes back as the ISO time of that day’s local
  midnight, from `toISOString()`. In Los Angeles, January 15, 2024 is
  `'2024-01-15T08:00:00.000Z'`; in Tokyo it’s `'2024-01-14T15:00:00.000Z'`.
  Read it with `new Date()` rather than taking the date from the text. On a
  day whose clocks skip midnight for daylight saving time, it’s the time of
  1:00, the day’s first moment.
- **A default date** comes back the same way, as the ISO time of its day’s
  local midnight, if `onChange` reports it again.
- **One date:** each click calls `onChange({ dateStart })`, with no
  `dateEnd` key.
- **A range:** the first click calls
  `onChange({ dateEnd: null, dateStart })`. The second completes the range,
  swapping the two if the second day is earlier. A click after that starts
  a new range. Between the clicks, pointing at a later day highlights the
  days between the first one and it; pointing at an earlier day highlights
  none.

### Which day a date means

A date-only string such as `'2024-01-15'` means that day in the local time
zone, and `'2024-01'` or `'2024'` the 1st of that month. Any other date,
whether a `Date`, a timestamp or a string with a time, means the local day
its time falls on. A date-only string for a day its month doesn’t have,
such as `'2024-02-31'`, is invalid, as is a string `new Date()` can’t read,
and the picker treats an invalid date as none.

### Limiting the months

`monthLimitFirst` and `monthLimitLast` stop the arrows and the
[year input](#year-input) at those months, and `initialMonth` is kept
within them. They’re whole months: the days before today in this month can
still be picked. With `isTwoUp`, `monthLimitLast` is the last month the
second calendar can show.

```tsx
import { DatePicker, getMonthFromDate } from '@acusti/date-picker';

const thisMonth = getMonthFromDate(new Date());

export function StayPicker({
    onStay,
}: {
    onStay: (checkIn: string, checkOut: string) => void;
}) {
    return (
        <DatePicker
            isRange
            isTwoUp
            monthLimitFirst={thisMonth}
            monthLimitLast={thisMonth + 11} // 12 months, this one included
            onChange={({ dateEnd, dateStart }) => {
                if (dateEnd) onStay(dateStart, dateEnd);
            }}
        />
    );
}
```

### Year input

The year in each month’s title can be edited. Hovering it outlines it like
a text field, and on touch screens it has a dotted underline. Clicking it,
or pressing Enter or Space when it has focus, turns it into a field:

- Type a year and press Enter, or blur the input, to go to that year.
- ↑ and ↓ step the year by one, while Shift+↑, Shift+↓ and Page Up/Page
  Down step the year by ten, moving the calendar as they go.
- Escape goes back to the year the field opened with.

The month stays the same unless the limits rule it out in that year, in
which case the calendar goes to the nearest month they allow; a year
outside the limits goes to the nearest one within them. With `isTwoUp`,
each calendar’s year can be edited, and the two months stay consecutive. A
year before 1 shows with its era (`1 BC`), and the field counts down from 0
for it, so typing `0` goes to 1 BC and `-1` to 2 BC. Where the limits allow
only one year, the titles are plain text.

### Keyboard and screen readers

Each day is a `<button>` whose accessible name is the full date in the
locale (“Monday, January 15, 2024”), so Tab moves through the arrows, the
year and the days, and Enter or Space picks a day. There is no arrow-key
movement between days. The selected days, the range and today are shown
only with classes, not with ARIA states such as `aria-pressed`. At a limit,
an arrow gets the `disabled` class and does nothing, but stays focusable.
The weekday headings are hidden from screen readers, and each calendar has
a `lang` attribute with its locale.

### Localization

Pass a BCP 47 tag as `locale`, and translations of the arrows’ accessible
names as `labels`:

```tsx
import { DatePicker } from '@acusti/date-picker';

declare function handleChange(payload: { dateStart: string }): void;

export const FrenchPicker = () => (
    <DatePicker
        labels={{
            nextMonth: 'Mois suivant',
            previousMonth: 'Mois précédent',
        }}
        locale="fr-FR"
        onChange={handleChange}
    />
);
```

- **Default:** `'en-US'`, not the runtime’s locale, so a page prerendered
  on a server hydrates with the same text in the browser. Pass the locale
  from your app’s i18n state or the request’s `Accept-Language` header.
- **Fallback:** a tag that `Intl` can’t use, malformed (`en_US`) or unknown
  to it (`zz`), falls back to `'en-US'`. Each engine decides that with its
  own locale data, so a locale a browser lacks but Node has renders
  differently on each and mismatches on hydration.
- **What comes from `Intl`:** the titles, in the locale’s order
  (“2024年1月” in `ja-JP`); the weekday headings; the days’ numbers, in the
  locale’s digits (“١٥” in `ar-EG`); and each day’s accessible name (“lundi
  15 janvier 2024”). Dates are always in the Gregorian calendar.
- **Weekday headings** use the locale’s short names (“lun.”), or narrow
  ones (“ح”) in locales whose short names don’t fit a day’s column, such as
  Arabic, Thai and European Portuguese.
- **First day of the week:** the locale’s (Monday in `fr-FR`, Saturday in
  `ar-EG`), from `Intl.Locale`’s week info; engines without it start on
  Sunday. `weekStartsOn` overrides it, as does a `-u-fw-` extension in the
  tag (`en-US-u-fw-mon`) where the engine has week info. A prerendered page
  should pass `weekStartsOn` too, since some browsers still lack week info.
- **Right to left:** set `dir="rtl"` on an element around the picker, which
  has no `dir` prop. The grid, the range and the arrows follow it.
- **The year field** reads the locale’s digits as well as ASCII ones.

### Styling

Each component renders its stylesheet in a React 19
`<style href precedence="medium">`, which React puts in the document’s
`<head>` once, however many pickers there are. The colors are set in that
stylesheet, not in custom properties, so change them with selectors more
specific than its own, scoped with the `className` prop:

```css
.my-picker .uktmonthcalendar-month-day-item.start-date::after,
.my-picker .uktmonthcalendar-month-day-item.end-date::after {
    background-color: #0b6e4f;
}
```

| Class                              | On                                                          |
| ---------------------------------- | ----------------------------------------------------------- |
| `.uktdatepicker`                   | `DatePicker`’s root, with `className` added                 |
| `.two-up`                          | the root, with `isTwoUp`                                    |
| `.left-arrow`, `.right-arrow`      | the arrow buttons (`.uktdatepicker-range-arrow`)            |
| `.disabled`                        | an arrow at a limit                                         |
| `.uktmonthcalendar`                | each month’s root (`MonthCalendar`’s `className` goes here) |
| `.is-range`                        | each month’s root, in range mode                            |
| `.uktmonthcalendar-month-day-item` | each day button, and each empty cell (with `.is-empty`)     |
| `.start-date`, `.end-date`         | the selected day, or the range’s first and last days        |
| `.is-selected`                     | the days between them, or up to the day under the mouse     |
| `.is-today`                        | today, added in the browser only                            |

The one custom property, `--uktmonthcalendar-year-width`, is set on the
year field (`.uktmonthcalendar-month-title-year-input`) to the width of the
year it replaced, and sets that field’s width.

## API Reference

Props that take a month use a month number: the number of months since
January 1970. January 1970 is `0`, January 2024 is `648`, and December 1969
is `-1`. Make one with [`getMonthFromDate`](#getmonthfromdate) and read it
with [`getYearFromMonth`](#getyearfrommonth) and
[`getMonthNameFromMonth`](#getmonthnamefrommonth).

### DatePicker

```ts
type Props = {
    className?: string;
    defaultDateEnd?: Date | null | number | string;
    defaultDateStart?: Date | null | number | string;
    initialMonth?: number;
    isRange?: boolean;
    isTwoUp?: boolean;
    labels?: { nextMonth?: string; previousMonth?: string };
    locale?: string;
    monthLimitFirst?: number;
    monthLimitLast?: number;
    onChange: (payload: {
        dateEnd?: null | string;
        dateStart: string;
    }) => void;
    showEndInitially?: boolean;
    useMonthAbbreviations?: boolean;
    weekStartsOn?: number;
};
```

The props type isn’t exported; use `ComponentProps<typeof DatePicker>` from
React.

- `className`: added to the root `.uktdatepicker` element.
- `defaultDateEnd`, `defaultDateStart`: the range end and the date (or
  range start) selected on mount. `null`, `''` and an invalid date mean
  none. See [Which day a date means](#which-day-a-date-means).
- `initialMonth`: the month number to show first. Default: the month of
  `defaultDateStart`; with no start date, of `defaultDateEnd`, or else of
  today. With `isTwoUp`, an end date’s month or today’s is the second month
  shown.
- `isRange`: pick a range. Default: `true` if `defaultDateEnd` is anything
  but `null` or `undefined`.
- `isTwoUp`: show two consecutive months; the arrows move by two. Default
  `false`.
- `labels`: the arrows’ accessible names. Default `'Previous Month'` and
  `'Next Month'`.
- `locale`: a BCP 47 tag. Default `'en-US'`.
- `monthLimitFirst`, `monthLimitLast`: the first and last month numbers the
  picker can show. See [Limiting the months](#limiting-the-months).
- `onChange`: required. See
  [What onChange reports](#what-onchange-reports).
- `showEndInitially`: open on `defaultDateEnd`’s month (the second month
  with `isTwoUp`) when both defaults are set. Default `false`.
- `useMonthAbbreviations`: titles like “Jan 2024”. Default `false`.
- `weekStartsOn`: the first day of the week, from `0` (Sunday) to `6`
  (Saturday); `7` is Sunday too. Default: the locale’s.

### MonthCalendar

```ts
type Props = {
    className?: string;
    dateEnd?: Date | null | number | string;
    dateEndPreview?: null | string;
    dateStart?: Date | null | number | string;
    isRange?: boolean;
    locale?: string;
    month: number;
    monthLimitFirst?: number;
    monthLimitLast?: number;
    onChange?: (date: string) => void;
    onChangeEndPreview?: (date: string) => void;
    onChangeMonth?: (month: number) => void;
    title?: string;
    useMonthAbbreviations?: boolean;
    weekStartsOn?: number;
};
```

One month’s grid, with no arrows and no state of its own: it highlights
only the `dateStart` and `dateEnd` you pass. Its props type isn’t exported
either; use `ComponentProps<typeof MonthCalendar>`.

- `month`: required; the month number to show.
- `dateStart`, `dateEnd`: the days to mark `.start-date` and `.end-date`,
  with the days between them marked `.is-selected`. They’re swapped if out
  of order, and can be in other months. See
  [Which day a date means](#which-day-a-date-means).
- `dateEndPreview`: with no `dateEnd`, the days between `dateStart` and
  this one are marked `.is-selected`, if this one is later. It isn’t
  swapped like `dateEnd`.
- `isRange`: adds `.is-range`, and calls `onChangeEndPreview` when the
  mouse enters a day.
- `onChange`: called with a clicked day as the ISO time of its local
  midnight.
- `onChangeEndPreview`: called the same way, when the mouse enters a day in
  range mode.
- `onChangeMonth`: called with a month number when someone changes the year
  in the title. Passing it makes the year editable, unless `title` is
  passed or the limits allow only one year.
- `monthLimitFirst`, `monthLimitLast`: the months the year input can go to.
- `title`: shown in place of the formatted title, in `locale`’s language.
- `className`, `locale`, `useMonthAbbreviations`, `weekStartsOn`: as for
  `DatePicker`.

### getMonthFromDate

```ts
const getMonthFromDate: (date: Date, asUTC?: boolean) => number;
```

The month number of `date`, from its local year and month, or its UTC ones
with `asUTC`. In Los Angeles, `getMonthFromDate(new Date('2024-01-01'))` is
`647` (December 2023), and with `asUTC` it’s `648`.

### getYearFromMonth

```ts
const getYearFromMonth: (month: number) => number;
```

The calendar year of a month number: `getYearFromMonth(648)` is `2024`.

### getMonthNameFromMonth

```ts
const getMonthNameFromMonth: (month: number, locale?: string) => string;
```

The month’s name in `locale` (default `'en-US'`), without its year:
`'January'` for `648`, `'janvier'` with `'fr-FR'`. Returns `''` for a month
that isn’t a finite number.

### getMonthAbbreviationFromMonth

```ts
const getMonthAbbreviationFromMonth: (month: number, locale?: string) => string;
```

The same, abbreviated: `'Jan'` for `648`, `'janv.'` with `'fr-FR'`.

### getDateFromMonthAndDay

```ts
const getDateFromMonthAndDay: (month: number, day: number, asUTC?: boolean) => Date;
```

A `Date` at midnight on that day of the month, local time, or UTC with
`asUTC`. A day past the end of the month rolls over as it does with `Date`,
so day `0` is the last day of the month before.

### getLastDateFromMonth

```ts
const getLastDateFromMonth: (month: number, asUTC?: boolean) => Date;
```

The last day of the month at midnight, local time or UTC:
`getLastDateFromMonth(649).getDate()` is `29` (February 2024).
