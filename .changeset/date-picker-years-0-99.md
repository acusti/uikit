---
'@acusti/date-picker': patch
---

A calendar for a month in the years 0 to 99 now shows that year’s days
(before it showed 1900–1999’s), so `onChange` and `data-date` report the
right year and February in the year 0 has its 29th. Same with the exported
`getDateFromMonthAndDay` and `getLastDateFromMonth` utils.
