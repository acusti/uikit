# @acusti/date-picker

## 0.16.5

### Patch Changes

- 5a4ccdf: An a11y fix: the blank cells before the first of the month and
  after its last day are now empty `<div>`s instead of disabled, empty
  `<button>`s, so screen readers no longer list them as unnamed buttons.

    They keep the `uktmonthcalendar-month-day-item is-empty` classes, so
    styles written for those classes still apply. The class now sets
    `box-sizing: border-box`, as a button already had, so a border or
    padding added to it sizes blank cells and days alike.

- 905cfc9: Each day in the calendar is now named by its full date for
  screen readers (“Tuesday, February 12, 1985”), so someone moving between
  months hears which day they’re on, not just its number. The button still
  shows only the number. The name is in English, like the weekday headings,
  and a day before year 1 gets its era (“2 BC”).
- 0482666: A calendar for a month in the years 0 to 99 now shows that
  year’s days (before it showed 1900–1999’s), so `onChange` and `data-date`
  report the right year and February in the year 0 has its 29th. Same with
  the exported `getDateFromMonthAndDay` and `getLastDateFromMonth` utils.

## 0.16.4

### Patch Changes

- a8df5b6: Fix picking a date in a server-rendered `DatePicker` west of
  UTC. Clicking a day picked the day before when the calendar had been
  rendered on a server in a different time zone, because the day’s
  `data-date` held a time from the server’s time zone, which hydration
  doesn’t update. `data-date` is now the day’s calendar date
  (`YYYY-MM-DD`), the same on the server and in the browser. `onChange`
  reports the ISO time of the clicked day’s local midnight, as it already
  did for a calendar rendered in the browser.

    If your own code or tests read a day button’s `data-date` (an internal
    attribute the README doesn’t document), expect `2027-03-20` where it
    used to find an ISO time such as `2027-03-20T07:00:00.000Z`.

- 97a58c2: A two-up `DatePicker` with `monthLimitLast` now opens on its
  last two months when the month it opens on falls in the last month or
  later: the start date’s month, `initialMonth`, the end date’s month with
  `showEndInitially`, or, with no date picked, today’s month (as in a
  picker for past dates whose last month is the current one). It used to
  open a month early, on the two months before the last, so that month
  stayed hidden until you pressed Next.

## 0.16.3

### Patch Changes

- 4ceb8ae: Fix today’s date highlight mismatching after server rendering

    `MonthCalendar` read the current date during render, so server-rendered
    markup could mark a different day as today than the client (the
    server’s clock and timezone differ from the user’s), and React doesn’t
    repair mismatched attributes when hydrating. Today’s date is now read
    with `useSyncExternalStore`, so server and hydration renders omit the
    `is-today` class and the client adds it right after hydrating.

## 0.16.2

### Patch Changes

- f329612: Rebuild with a new React Compiler toolchain

    The published build now runs through a different React Compiler
    toolchain internally. Output is verified equivalent to the previous
    build: React Compiler memoization is unchanged, with zero compiler
    bailouts. No API or behavior changes.

## 0.16.1

### Patch Changes

- f86e693: Rebuild with the modernized build pipeline

    The published artifacts are now built with @vitejs/plugin-react v6 (oxc
    JSX transform) with the React Compiler applied via
    @rolldown/plugin-babel and `reactCompilerPreset`, replacing the
    previous plugin-react v5 Babel pipeline; type declarations are emitted
    by the native TypeScript 7 compiler instead of unplugin-dts. Output is
    verified equivalent: React Compiler memoization is present with zero
    compiler bailouts, and declarations are unchanged apart from preserving
    inline `type` qualifiers on imports. No API or behavior changes.

## 0.16.0

### Minor Changes

- 6ec2fff: Refactor CSS handling to minify styles in the prod build via
  lightningcss and remove now useless @acusti/styling dependency (no
  benefit from its minification functionality)

## 0.15.0

### Minor Changes

- d72a772: **Breaking:** DatePicker now uncontrolled with
  `defaultDateStart`/`defaultDateEnd` props
    - **Renamed props:**: `dateStart` → `defaultDateStart`, `dateEnd` →
      `defaultDateEnd`
    - **Behavior change:**: DatePicker is now fully uncontrolled - props
      only set initial values, not ongoing state
    - **Reset pattern:**: To reset the picker’s state, change the
      component’s `key` prop instead of updating date props
    - **Migration:**
        - Replace `dateStart`/`dateEnd` with
          `defaultDateStart`/`defaultDateEnd`
        - Implement key-based reset for clearing selected dates
        - Remove any logic that updates date props to control the picker
          externally

    **Before:**

    ```tsx
    <DatePicker
        dateStart={selectedDate}
        dateEnd={endDate}
        onChange={handleChange}
    />
    ```

    **After:**

    ```tsx
    <DatePicker
        key={resetKey}
        defaultDateStart={selectedDate}
        defaultDateEnd={endDate}
        onChange={handleChange}
    />
    ```

    This change resolves ` react-hooks/set-state-in-effect` ESLint errors
    and follows React conventions for uncontrolled components.

### Patch Changes

- Updated dependencies [f69a491]
    - @acusti/styling@2.1.1

## 0.14.1

### Patch Changes

- 6fdb386: Replace nullish ternary with simpler nullish coalescing
  operator.

## 0.14.0

### Minor Changes

- 316e8a3: Increase selected date range background color contrast (a11y).
- b335084: Scope range styles to only apply to `MonthCalendar` components
  when `isRange` to prevent range styles from affecting single date
  selection.
- 571dbaa: Distinguish today in `MonthCalendar` as having a red day number,
  which is simpler and more intuitive. The visual UI vocabulary is now
  completely distinct from the rest of the UI, which uses border for
  hovered date and background for selected days and date ranges.

## 0.13.0

### Minor Changes

- d583745: Parse (validate) `props.month` in `MonthCalendar` by adding
  checks to ensure that it’s a finite number within the safe integer range.
  If invalid, it defaults to the current month or clamps the value,
  improving robustness against incorrect prop values. Prevents error: Array
  length must be a positive integer of safe magnitude.
- 91ebab9: 🐞 Clamp initialMonth within monthLimit bounds, ensuring that
  the `initialMonth` value is constrained between `monthLimitFirst` and
  `monthLimitLast`, accounting for two-up mode. This prevents the date
  picker from initializing outside allowed month limits.
- 5e1b41c: Replace month navigation divs with buttons for accessibility
- d3a2908: Highlight today’s date in MonthCalendar by adding a new
  `.is-today` class.

## 0.12.0

### Minor Changes

- b587309: Update all React components to use the modern (v17+)
  [React JSX transform](https://legacy.reactjs.org/blog/2020/09/22/introducing-the-new-jsx-transform.html)

### Patch Changes

- Updated dependencies [b587309]
    - @acusti/styling@2.1.0

## 0.11.1

### Patch Changes

-   - Updated dependencies
        - @acusti/styling@2.0.1

## 0.11.0

### Minor Changes

- e42f474: Use vite in library mode to build all packages and cleanup the
  build artifacts to only include required files. This means no more test
  files in the build and no more src/ directory.
- d328a73: Adapt package to use react-compiler as part of vite build
  process and to remove all manual memoization. Also includes some small
  changes to strictly follow react-compiler’s rules of react and to
  workaround as-of-yet unimplemented features involving mutating
  destructured component props and the nullish coalescing assignment
  operator.

    **Note:** this is a breaking change because the packages now depend on
    react v19+ and are no longer compatible with anything before the
    introduction of the react/compiler-runtime.

### Patch Changes

- Updated dependencies [e42f474]
- Updated dependencies [d328a73]
    - @acusti/styling@2.0.0

## 0.10.1

### Patch Changes

- 29e79c3: Update react peerDependencies to include experimental releases
  of react so it can be used with the new Activity and ViewTransition
  components
  ([reference](https://react.dev/blog/2025/04/23/react-labs-view-transitions-activity-and-more))
- Updated dependencies [29e79c3]
    - @acusti/styling@1.1.1

## 0.10.0

### Minor Changes

- Update all NPM and CI dependencies to latest, including eslint,
  typescript (v5.8.3), vitest, babel, and node-gyp, resolving all known
  security vulnerabilities, and adopt the eslint canonical plugin and
  enable new rules.

### Patch Changes

- Updated dependencies
    - @acusti/styling@1.1.0

## 0.9.0

### Minor Changes

- 7e9f68d Allow @acusti/styling ^0.7.2 to support react previous react
  versions (less than v19)

## 0.8.1

### Patch Changes

- 3f3d39d: Switch over all eslint sorting and organizing rules to use the
  Perfectionist plugin and enable the eslint no-duplicate-imports rule
- Updated dependencies [3f3d39d]
    - @acusti/styling@1.0.1
