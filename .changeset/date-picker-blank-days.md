---
'@acusti/date-picker': patch
---

An a11y fix: the blank cells before the first of the month and after its
last day are now empty `<div>`s instead of disabled, empty `<button>`s, so
screen readers no longer list them as unnamed buttons.

They keep the `uktmonthcalendar-month-day-item is-empty` classes, so styles
written for those classes still apply. The class now sets
`box-sizing: border-box`, as a button already had, so a border or padding
added to it sizes blank cells and days alike.
