---
'@acusti/date-picker': patch
---

A date-only string passed as a date to `DatePicker` or `MonthCalendar` now
means that day in the local time zone, so west of UTC the day before is no
longer highlighted. `'2024-01-15'` is January 15, and `'2024-01'` and
`'2024'` are the 1st of that month or year. A day its month doesn’t have,
such as `'2024-02-31'`, is now no date, where Chrome read it as March 2.
