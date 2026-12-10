---
'@acusti/date-picker': minor
---

The year in each month’s title can now be edited: click or tap it (or press
Enter on it) and type a year, or step it with ↑ and ↓ (Shift or Page Up /
Page Down for ten at a time). Hitting Enter/Return or blurring the field
submits the change, and Escape discards it. The month stays the same where
`monthLimitFirst` and `monthLimitLast` allow it, and two-up calendars stay
consecutive. The year keeps its place in a `locale`’s title (`1985年2月` in
`ja-JP`) and uses its digits. At rest an editable title has 1px more space
on each side of the year (3px in Japanese and Chinese); the year shows an
outline on hover and a dotted underline on touch screens.

The year is always editable, unless `monthLimitFirst` and `monthLimitLast`
allow only one year. `MonthCalendar` gets the same behavior from its new
`onChangeMonth`, `monthLimitFirst` and `monthLimitLast` props, and takes
`useMonthAbbreviations` too.

The year is a `button.uktmonthcalendar-month-title-year` inside the title’s
`h3`, and the field it turns into is
`input.uktmonthcalendar-month-title-year-input`. Styles that target the
`h3`’s text apply to both.
