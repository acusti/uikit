---
'@acusti/date-picker': patch
---

A two-up `DatePicker` with `monthLimitLast` now opens on its last two
months when the month it opens on falls in the last month or later: the
start date’s month, `initialMonth`, the end date’s month with
`showEndInitially`, or, with no date picked, today’s month (as in a picker
for past dates whose last month is the current one). It used to open a
month early, on the two months before the last, so that month stayed hidden
until you pressed Next.
