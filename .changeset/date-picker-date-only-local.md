---
'@acusti/date-picker': patch
---

A date-only string such as `'2024-01-15'` passed as a date to `DatePicker`
or `MonthCalendar` now means that day in the local time zone, so west of
UTC the day before is no longer highlighted.
