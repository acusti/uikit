---
'@acusti/date-picker': minor
---

`DatePicker` now reports `defaultDateStart` and `defaultDateEnd` in
`onChange` as the ISO time of that day’s local midnight, the same form as a
clicked day, and treats an invalid default as no date.
