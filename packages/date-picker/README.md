# @acusti/date-picker

[![Open on npmx.dev](https://npmx.dev/api/registry/badge/version/@acusti/date-picker)](https://npmx.dev/package/@acusti/date-picker)
[![minzip size](https://bundlebadge.acusti.ca/minzip/@acusti/date-picker)](https://bundlebadge.acusti.ca/package/@acusti/date-picker)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/dependencies/@acusti/date-picker)](https://npmx.dev/package/@acusti/date-picker)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/downloads-month/@acusti/date-picker)](https://npmx.dev/package/@acusti/date-picker)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/updated/@acusti/date-picker)](https://npmx.dev/package/@acusti/date-picker)

A small React date picker library with support for single date selection,
date ranges, and two-up month calendar views. Built with accessibility and
user experience in mind, featuring smooth navigation, intelligent date
range handling, and customizable styling.

## Key Features

- **Single & Range Selection** - Pick individual dates or date ranges with
  intelligent range logic
- **Two-Up Calendar View** - Display two months side-by-side for easier
  range selection
- **Month Navigation** - Smooth navigation with optional month limits for
  business logic
- **Year Input** - Click the year in a month’s title to type another, or
  step it with ↑ and ↓
- **Smart Range Handling** - Automatic date swapping and preview
  highlighting
- **Flexible Date Input** - Accepts Date objects, ISO strings, or
  timestamps
- **Customizable Display** - Month abbreviations, custom styling, and
  layout options
- **Localized** - Month and day names, title order, digits and the first
  day of the week come from `Intl` for any locale, and the layout works
  right to left
- **Built-in Styling** - Attractive default styles with CSS custom property
  theming
- **Accessibility Ready** - Keyboard navigation and screen reader support

## Installation

```bash
npm install @acusti/date-picker
# or
yarn add @acusti/date-picker
```

## Quick Start

```tsx
import { DatePicker } from '@acusti/date-picker';
import { useState } from 'react';

// Simple single date picker
function SimpleDatePicker() {
    const [selectedDate, setSelectedDate] = useState('');

    return (
        <DatePicker
            onChange={({ dateStart }) => setSelectedDate(dateStart)}
            defaultDateStart={selectedDate}
        />
    );
}

// Date range picker
function DateRangePicker() {
    const [dateRange, setDateRange] = useState({ start: '', end: '' });

    const handleChange = ({ dateStart, dateEnd }) => {
        setDateRange({ start: dateStart, end: dateEnd ?? '' });
    };

    return (
        <DatePicker
            isRange
            isTwoUp
            onChange={handleChange}
            defaultDateStart={dateRange.start}
            defaultDateEnd={dateRange.end}
            useMonthAbbreviations
        />
    );
}
```

### Key Props

- **`onChange`**
  (`(payload: { dateStart: string; dateEnd?: null | string }) => void`,
  required): Called whenever the selected date or range changes; dates are
  ISO timestamps for the selected day’s local midnight, and `dateEnd` is
  `null` while a range selection is incomplete.
- **`isRange`** (`boolean`, default `defaultDateEnd != null`): Enables
  selecting a start and end date range with hover preview and automatic
  date swapping.
- **`isTwoUp`** (`boolean`, default `false`): Renders two consecutive
  months side by side.
- **`defaultDateStart`** (`Date | string | number`): Initial selected date
  (or range start) when the uncontrolled picker mounts.
- **`defaultDateEnd`** (`Date | string | number`): Initial range end date
  when `isRange` is enabled.
- **`locale`** (`string`): BCP 47 locale tag used with `Intl` for month and
  day names, digits, and first day of the week.
- **`weekStartsOn`** (`number`, `0`–`6`): Overrides the first day of the
  week (`0` for Sunday through `6` for Saturday) instead of deriving it
  from `locale`.

## Component Behavior

The `DatePicker` component is **uncontrolled**, meaning it manages its own
internal state. The `defaultDateStart` and `defaultDateEnd` props are used
only to set the default state when the component first mounts.

### Year Input

The year in each month’s title looks like the rest of the title until
someone reaches for it: hovering it outlines it like a text field, and on
touch screens it has a dotted underline. Clicking or tapping it, or
pressing Enter or Space when it has focus, turns it into a field:

- **Typing** a year and pressing Enter, or leaving the field, goes to that
  year
- **↑ and ↓** step the year by one, and **Shift+↑ / ↓** or **Page Up / Page
  Down** by ten, moving the calendar as they go
- **Escape** goes back to the year the field opened with

The month stays the same, unless `monthLimitFirst` or `monthLimitLast` rule
it out in that year, in which case the calendar goes to the nearest month
they allow. A year outside the limits goes to the nearest one within them.
With `isTwoUp`, each calendar’s year can be edited, and the two months stay
consecutive. A year before 1 shows with its era (`1 BC`), and the field
counts down from 0 for it, so typing `0` goes to 1 BC and `-1` to 2 BC.

Where `monthLimitFirst` and `monthLimitLast` allow only one year, the
titles stay plain text.

### Resetting State

To reset the date picker’s internal state (for example, to clear selected
dates), change the component’s `key` prop:

```tsx
function DatePickerWithReset() {
    const [resetKey, setResetKey] = useState(0);
    const [selectedDates, setSelectedDates] = useState({
        start: '',
        end: '',
    });

    const handleReset = () => {
        setResetKey((prev) => prev + 1); // This will reset the DatePicker
        setSelectedDates({ start: '', end: '' });
    };

    return (
        <div>
            <DatePicker
                key={resetKey} // Changing this resets all internal state
                defaultDateStart={selectedDates.start}
                defaultDateEnd={selectedDates.end}
                onChange={({ dateStart, dateEnd }) => {
                    setSelectedDates({
                        start: dateStart,
                        end: dateEnd ?? '',
                    });
                }}
            />
            <button onClick={handleReset}>Reset Dates</button>
        </div>
    );
}
```

## Localization

Pass a BCP 47 locale tag as `locale` to name months and days in that
locale:

```tsx
<DatePicker
    labels={{ nextMonth: 'Mois suivant', previousMonth: 'Mois précédent' }}
    locale="fr-FR"
    onChange={handleChange}
/>
```

- **The default is `'en-US'`, not the runtime’s locale.** A page
  prerendered on a server and hydrated in the browser would otherwise
  render different text on each (the server’s locale is rarely the
  visitor’s) and mismatch on hydration. Pass the locale explicitly, from
  your app’s i18n state or the request’s `Accept-Language` header. A tag
  `Intl` can’t use, malformed (`en_US`) or unknown to it, falls back to
  `'en-US'`. Each engine decides that with its own locale data, and Node
  has every CLDR locale where browsers have fewer: a locale the browser
  lacks (`bho`, say) renders in `'en-US'` there, and on a prerendered page
  mismatches on hydration. Each month calendar marks its text with that
  locale in a `lang` attribute, so screen readers read it in the right
  language.
- **What `Intl` produces:** the month titles (in the locale’s order, such
  as “2027年9月” in `ja-JP`), abbreviated titles, weekday headings, the
  days’ numbers (in the locale’s digits, such as “١٢” in `ar-EG`) and each
  day button’s accessible name (“mardi 12 février 1985”). Dates are always
  in the Gregorian calendar, which the grid is laid out in, even where the
  locale’s default is another (`th-TH`, `fa-IR`).
- **Weekday headings** are the locale’s short names (“Sun”, “lun.”), except
  in the locales whose short names fill or overflow a day’s column, such as
  Arabic, Persian, Thai and European Portuguese, which get narrow ones
  (“ح”). Of those, the locales CLDR has no narrow names for, such as
  Swahili, Yiddish and Bhojpuri, keep their short names even though they
  may overflow, since Intl’s narrow names for them are English initials.
  Screen readers skip the headings, since each day’s button names its
  weekday in full.
- **The first day of the week** is the locale’s (Monday in `fr-FR`,
  Saturday in `ar-EG`), read from `Intl.Locale`’s week info. Engines
  without it start the week on Sunday. `weekStartsOn` overrides it, from 0
  (Sunday) to 6 (Saturday), and so does a `-u-fw-` extension in the tag
  (`en-US-u-fw-mon`) where the engine has week info.
- **A prerendered page should pass `weekStartsOn` too.** Node has week
  info, but some browsers still in use don’t (Firefox added it only
  recently). A server would render an `fr-FR` calendar starting on Monday,
  and such a browser would hydrate it starting on Sunday, a mismatch in
  every cell. Decide the first day on the server, alongside the locale, and
  pass both to the client.
- **`labels`** holds the copy `Intl` can’t produce: the arrows’ accessible
  names, `previousMonth` and `nextMonth`, which default to “Previous Month”
  and “Next Month”.
- **Right to left:** set `dir="rtl"` on an element around the picker (it
  takes no `dir` prop). The grid, the range and the arrows lay out from the
  right, and the arrows’ chevrons point outward.
- **The year input** stays where the locale puts the year in the title
  (`1985年2月` in `ja-JP`), and shows and reads the year in the locale’s
  digits (`١٩٨٥` in `ar-EG`) as well as ASCII ones.

## API Reference

### DatePicker Component

```tsx
type Props = {
    /** Additional CSS class name for styling */
    className?: string;

    /** Default end date for range selection (Date object, ISO string, timestamp, or null) */
    defaultDateEnd?: Date | string | number | null;

    /** Default start date for single or range selection (Date object, ISO string, timestamp, or null) */
    defaultDateStart?: Date | string | number | null;

    /** Initial month to display (number of months since January 1970) */
    initialMonth?: number;

    /** Enable date range selection mode */
    isRange?: boolean;

    /** Display two months side-by-side */
    isTwoUp?: boolean;

    /** Accessible names for the arrows, each defaulting to its English name */
    labels?: { nextMonth?: string; previousMonth?: string };

    /** BCP 47 locale tag for month and day names (default: 'en-US') */
    locale?: string;

    /** Earliest month that can be navigated to */
    monthLimitFirst?: number;

    /** Latest month that can be navigated to */
    monthLimitLast?: number;

    /** Callback when dates are selected */
    onChange: (payload: {
        dateEnd?: string | null;
        dateStart: string;
    }) => void;

    /** Show end date’s month initially (when both start and end dates exist) */
    showEndInitially?: boolean;

    /** Use abbreviated month names (Jan, Feb, etc.) */
    useMonthAbbreviations?: boolean;

    /** First day of the week, 0 (Sunday) to 6 (default: the locale’s) */
    weekStartsOn?: number;
};
```

### MonthCalendar Component

For advanced use cases, you can use the individual month calendar:

```tsx
import { MonthCalendar } from '@acusti/date-picker';

type MonthCalendarProps = {
    className?: string;
    dateEnd?: Date | string | number | null;
    dateEndPreview?: string | null;
    dateStart?: Date | string | number | null;
    isRange?: boolean;
    locale?: string; // BCP 47 tag (default: 'en-US')
    month: number; // Months since January 1970
    monthLimitFirst?: number; // the first month the title’s year can go to
    monthLimitLast?: number; // the last month the title’s year can go to
    onChange?: (date: string) => void;
    onChangeEndPreview?: (date: string) => void;
    onChangeMonth?: (month: number) => void; // makes the title’s year editable
    title?: string; // in place of the formatted title, in locale’s language
    useMonthAbbreviations?: boolean;
    weekStartsOn?: number; // 0 (Sunday) to 6 (default: the locale’s)
};
```

Passing `onChangeMonth` makes the year in the title editable, as in
`DatePicker`. It’s called with the month to show, and isn’t when a `title`
is passed or the limits allow only one year.

### Utility Functions

```tsx
import {
    getMonthFromDate,
    getYearFromMonth,
    getMonthNameFromMonth,
    getMonthAbbreviationFromMonth,
} from '@acusti/date-picker';

// Convert Date to month number (months since Jan 1970)
const monthNumber = getMonthFromDate(new Date());

// Convert month number to calendar year
const year = getYearFromMonth(monthNumber);

// Get full month name, in en-US or the locale given
const monthName = getMonthNameFromMonth(monthNumber); // "January"
getMonthNameFromMonth(monthNumber, 'fr-FR'); // "janvier"

// Get abbreviated month name, in en-US or the locale given
const monthAbbr = getMonthAbbreviationFromMonth(monthNumber); // "Jan"
getMonthAbbreviationFromMonth(monthNumber, 'fr-FR'); // "janv."
```

## Usage Examples

### Booking System Date Range

**[🎮 Live Demo](https://uikit.acusti.ca/storybook/?path=/story/uikit-controls-datepicker-datepicker--booking-system-date-range)**

```tsx
import { DatePicker } from '@acusti/date-picker';
import { useState } from 'react';

function BookingDatePicker() {
    const [resetKey, setResetKey] = useState(0);
    const [checkIn, setCheckIn] = useState('');
    const [checkOut, setCheckOut] = useState('');
    const isValid = checkIn && checkOut;

    // Limit to next 12 months only
    const today = new Date();
    const monthLimitFirst = getMonthFromDate(today);
    const monthLimitLast = monthLimitFirst + 12;

    const handleClearDates = () => {
        setResetKey((prev) => prev + 1);
        setCheckIn('');
        setCheckOut('');
    };

    return (
        <div className="booking-date-picker">
            <h3>Select Your Stay</h3>
            <DatePicker
                key={resetKey}
                className="booking-calendar"
                defaultDateStart={checkIn}
                defaultDateEnd={checkOut}
                isRange
                isTwoUp
                monthLimitFirst={monthLimitFirst}
                monthLimitLast={monthLimitLast}
                onChange={({ dateStart, dateEnd }) => {
                    setCheckIn(dateStart);
                    setCheckOut(dateEnd ?? '');
                }}
                useMonthAbbreviations
            />

            <button
                onClick={handleClearDates}
                style={{
                    marginTop: '12px',
                    padding: '8px 16px',
                    border: '1px solid #ccc',
                    borderRadius: '4px',
                    cursor: 'pointer',
                }}
            >
                Clear Dates
            </button>

            {isValid ? (
                <div
                    className="booking-summary"
                    style={{
                        marginTop: '16px',
                        padding: '16px',
                        border: '1px solid #e1e5e9',
                        borderRadius: '8px',
                        backgroundColor: '#f8f9fa',
                    }}
                >
                    <p>
                        <strong>Check-in:</strong>{' '}
                        {new Date(checkIn).toLocaleDateString()}
                    </p>
                    <p>
                        <strong>Check-out:</strong>{' '}
                        {new Date(checkOut).toLocaleDateString()}
                    </p>
                    <p>
                        <strong>Duration:</strong>{' '}
                        {(() => {
                            const checkInTime = new Date(
                                checkIn,
                            ).getTime();
                            const checkOutTime = new Date(
                                checkOut,
                            ).getTime();
                            const diffTime = checkOutTime - checkInTime;
                            const diffDays = Math.ceil(
                                diffTime / (1000 * 60 * 60 * 24),
                            );
                            return Math.max(0, diffDays);
                        })()}{' '}
                        nights
                    </p>
                </div>
            ) : null}
        </div>
    );
}
```

### Event Scheduler

**[🎮 Live Demo](https://uikit.acusti.ca/storybook/?path=/story/uikit-controls-datepicker-datepicker--event-scheduler)**

```tsx
import { DatePicker } from '@acusti/date-picker';
import { useState } from 'react';

function EventScheduler() {
    const [eventDate, setEventDate] = useState('');
    const [showPicker, setShowPicker] = useState(false);

    // Only allow future dates
    const monthLimitFirst = getMonthFromDate(new Date());

    return (
        <div className="event-scheduler">
            <div style={{ marginBottom: '16px' }}>
                <label
                    htmlFor="event-date"
                    style={{
                        display: 'block',
                        marginBottom: '8px',
                        fontWeight: 500,
                    }}
                >
                    Event Date:
                </label>
                <input
                    id="event-date"
                    type="text"
                    value={
                        eventDate
                            ? new Date(eventDate).toLocaleDateString()
                            : ''
                    }
                    onClick={() => setShowPicker(true)}
                    placeholder="Click to select date"
                    readOnly
                    style={{
                        padding: '8px 12px',
                        border: '2px solid #e1e5e9',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        width: '200px',
                    }}
                />
            </div>

            {showPicker ? (
                <div
                    style={{
                        position: 'relative',
                        zIndex: 1000,
                        marginTop: '8px',
                    }}
                >
                    <div
                        style={{
                            padding: '16px',
                            border: '1px solid #e1e5e9',
                            borderRadius: '8px',
                            backgroundColor: 'white',
                            boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)',
                        }}
                    >
                        <DatePicker
                            className="event-scheduler-story"
                            monthLimitFirst={monthLimitFirst}
                            onChange={({ dateStart }) => {
                                setEventDate(dateStart);
                                setShowPicker(false);
                            }}
                            dateStart={eventDate}
                        />
                        <button
                            onClick={() => setShowPicker(false)}
                            style={{
                                marginTop: '12px',
                                padding: '8px 16px',
                                border: '1px solid #ccc',
                                borderRadius: '4px',
                                cursor: 'pointer',
                            }}
                        >
                            Cancel
                        </button>
                    </div>
                </div>
            ) : null}
        </div>
    );
}
```

### Report Date Range Filter

```tsx
import { DatePicker } from '@acusti/date-picker';
import { useState, useEffect } from 'react';

function ReportFilter() {
    const [dateRange, setDateRange] = useState({
        start: '',
        end: '',
    });
    const [isOpen, setIsOpen] = useState(false);

    // Limit to past 2 years for historical reports
    const today = new Date();
    const monthLimitLast = getMonthFromDate(today);
    const monthLimitFirst = monthLimitLast - 24;

    const handleApplyRange = ({ dateStart, dateEnd }) => {
        setDateRange({
            start: dateStart,
            end: dateEnd || dateStart,
        });

        if (dateEnd) {
            setIsOpen(false);
        }
    };

    const formatDateRange = () => {
        if (!dateRange.start) return 'Select date range';

        const startDate = new Date(dateRange.start).toLocaleDateString();
        const endDate = dateRange.end
            ? new Date(dateRange.end).toLocaleDateString()
            : startDate;

        return `${startDate} - ${endDate}`;
    };

    return (
        <div className="report-filter">
            <button
                className="date-range-button"
                onClick={() => setIsOpen(!isOpen)}
            >
                📅 {formatDateRange()}
            </button>

            {isOpen ? (
                <div className="date-picker-dropdown">
                    <DatePicker
                        isRange
                        isTwoUp
                        monthLimitFirst={monthLimitFirst}
                        monthLimitLast={monthLimitLast}
                        onChange={handleApplyRange}
                        dateStart={dateRange.start}
                        dateEnd={dateRange.end}
                        showEndInitially={!!dateRange.end}
                    />
                </div>
            ) : null}
        </div>
    );
}
```

### Birthday Picker with Year Limits

**[🎮 Live Demo](https://uikit.acusti.ca/storybook/?path=/story/uikit-controls-datepicker-datepicker--birthday-picker)**

```tsx
import { DatePicker, getMonthFromDate } from '@acusti/date-picker';
import { useState } from 'react';

function BirthdayPicker() {
    const [resetKey, setResetKey] = useState(0);
    const [birthday, setBirthday] = useState('');

    // Reasonable age limits: 13 to 120 years ago
    const today = new Date();
    const maxAge = new Date(
        today.getFullYear() - 120,
        today.getMonth(),
        today.getDate(),
    );
    const minAge = new Date(
        today.getFullYear() - 13,
        today.getMonth(),
        today.getDate(),
    );

    const monthLimitFirst = getMonthFromDate(maxAge);
    const monthLimitLast = getMonthFromDate(minAge);

    // Start showing calendar at a reasonable age (25 years ago)
    const defaultMonth = getMonthFromDate(
        new Date(
            today.getFullYear() - 25,
            today.getMonth(),
            today.getDate(),
        ),
    );

    const handleClear = () => {
        setResetKey((prev) => prev + 1);
        setBirthday('');
    };

    return (
        <div className="birthday-picker">
            <h3>Enter Your Birthday</h3>
            <DatePicker
                key={resetKey}
                initialMonth={defaultMonth}
                monthLimitFirst={monthLimitFirst}
                monthLimitLast={monthLimitLast}
                onChange={({ dateStart }) => setBirthday(dateStart)}
                defaultDateStart={birthday}
            />

            {birthday ? (
                <>
                    <button
                        onClick={handleClear}
                        style={{
                            marginTop: '12px',
                            padding: '6px 12px',
                            border: '1px solid #dc3545',
                            borderRadius: '4px',
                            cursor: 'pointer',
                            backgroundColor: '#fff',
                            color: '#dc3545',
                            fontSize: '14px',
                        }}
                    >
                        Clear Birthday
                    </button>
                    <p
                        style={{
                            marginTop: '12px',
                            padding: '12px',
                            backgroundColor: '#e3f2fd',
                            borderRadius: '6px',
                        }}
                    >
                        <strong>
                            You are{' '}
                            {Math.floor(
                                (today.getTime() -
                                    new Date(birthday).getTime()) /
                                    (1000 * 60 * 60 * 24 * 365.25),
                            )}{' '}
                            years old
                        </strong>
                    </p>
                </>
            ) : null}
        </div>
    );
}
```

### Multi-Month Navigation

**[🎮 Live Demo](https://uikit.acusti.ca/storybook/?path=/story/uikit-controls-datepicker-datepicker--flexible-date-picker)**

```tsx
import { DatePicker, getMonthFromDate } from '@acusti/date-picker';
import { useState } from 'react';

function FlexibleDatePicker() {
    const [selectedDate, setSelectedDate] = useState('');
    const [viewMode, setViewMode] = useState<'single' | 'double'>(
        'single',
    );

    return (
        <div className="flexible-date-picker">
            <div style={{ marginBottom: '16px' }}>
                <label style={{ marginRight: '16px' }}>
                    <input
                        type="radio"
                        checked={viewMode === 'single'}
                        onChange={() => setViewMode('single')}
                        style={{ marginRight: '4px' }}
                    />
                    Single Month
                </label>
                <label>
                    <input
                        type="radio"
                        checked={viewMode === 'double'}
                        onChange={() => setViewMode('double')}
                        style={{ marginRight: '4px' }}
                    />
                    Two Months
                </label>
            </div>

            <DatePicker
                isTwoUp={viewMode === 'double'}
                useMonthAbbreviations={viewMode === 'double'}
                onChange={({ dateStart }) => setSelectedDate(dateStart)}
                dateStart={selectedDate}
            />

            {selectedDate ? (
                <div
                    style={{
                        marginTop: '16px',
                        padding: '12px',
                        border: '1px solid #e1e5e9',
                        borderRadius: '6px',
                    }}
                >
                    <strong>Selected:</strong>{' '}
                    {new Date(selectedDate).toLocaleDateString()}
                    <br />
                    <strong>Day of week:</strong>{' '}
                    {new Date(selectedDate).toLocaleDateString('en', {
                        weekday: 'long',
                    })}
                </div>
            ) : null}
        </div>
    );
}
```

### Custom Month Calendar Usage

```tsx
import { MonthCalendar, getMonthFromDate } from '@acusti/date-picker';
import { useState } from 'react';

function CustomCalendarGrid() {
    const [selectedDates, setSelectedDates] = useState<string[]>([]);
    const currentMonth = getMonthFromDate(new Date());

    const handleDateSelect = (date: string) => {
        setSelectedDates((prev) =>
            prev.includes(date)
                ? prev.filter((d) => d !== date)
                : [...prev, date],
        );
    };

    return (
        <div>
            <h3>Multi-Select Calendar</h3>
            <p>Click dates to select/deselect multiple dates</p>

            <MonthCalendar
                month={currentMonth}
                onChange={handleDateSelect}
                title="Select Multiple Dates"
            />

            <div className="selected-dates">
                <h4>Selected Dates ({selectedDates.length}):</h4>
                <ul>
                    {selectedDates.map((date) => (
                        <li key={date}>
                            {new Date(date).toLocaleDateString()}
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    );
}
```

## Styling

The date picker uses CSS custom properties for easy theming:

```css
.date-picker {
    /* Calendar colors */
    --date-picker-bg: #ffffff;
    --date-picker-border: #e0e0e0;
    --date-picker-text: #333333;

    /* Selected date colors */
    --date-picker-selected-bg: #007bff;
    --date-picker-selected-text: #ffffff;

    /* Range selection colors */
    --date-picker-range-bg: #e3f2fd;
    --date-picker-range-border: #2196f3;

    /* Hover states */
    --date-picker-hover-bg: #f5f5f5;

    /* Navigation arrows */
    --date-picker-arrow-color: #666666;
    --date-picker-arrow-hover: #333333;

    /* Month header */
    --date-picker-header-text: #333333;
    --date-picker-header-bg: #f8f9fa;
}

/* Custom styling example */
.booking-calendar {
    --date-picker-selected-bg: #28a745;
    --date-picker-range-bg: #d4edda;
    --date-picker-range-border: #28a745;
}

.event-calendar {
    --date-picker-selected-bg: #6f42c1;
    --date-picker-range-bg: #e2d9f3;
}
```

## Month Number System

The date picker uses an internal month numbering system where months are
represented as the number of months since January 1970:

- January 1970 = 0
- February 1970 = 1
- January 2024 = 648
- etc.

This system allows for efficient month calculations and navigation. The
utility functions handle the conversion between this system and standard
dates.

## Browser Compatibility

- **Modern Browsers** - Chrome, Firefox, Safari, Edge (latest versions)
- **Mobile Support** - iOS Safari, Android Chrome
- **SSR Compatible** - Works with Next.js, React Router, and other SSR
  frameworks

## Common Use Cases

- **Booking Systems** - Hotels, flights, rental properties
- **Event Management** - Conference registration, appointment scheduling
- **Reporting Tools** - Date range filters for analytics
- **Form Inputs** - Birthday selection, deadline setting
- **Content Management** - Publishing date selection
- **E-commerce** - Delivery date selection, sale periods
- **Project Management** - Milestone and deadline tracking

## Demo

See the
[Storybook documentation and examples](https://uikit.acusti.ca/storybook/?path=/docs/uikit-controls-datepicker-datepicker--docs)
for interactive demonstrations of all date picker features and
configurations.
