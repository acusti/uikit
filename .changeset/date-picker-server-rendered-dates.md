---
'@acusti/date-picker': patch
---

Fix picking a date in a server-rendered `DatePicker` west of UTC. Clicking
a day picked the day before when the calendar had been rendered on a server
in a different time zone, because the day’s `data-date` held a time from
the server’s time zone, which hydration doesn’t update. `data-date` is now
the day’s calendar date (`YYYY-MM-DD`), the same on the server and in the
browser. `onChange` reports the ISO time of the clicked day’s local
midnight, as it already did for a calendar rendered in the browser.

If your own code or tests read a day button’s `data-date` (an internal
attribute the README doesn’t document), expect `2027-03-20` where it used
to find an ISO time such as `2027-03-20T07:00:00.000Z`.
