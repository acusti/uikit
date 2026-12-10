---
'@acusti/date-picker': minor
---

Add a `locale` prop (a BCP 47 tag such as `'fr-FR'`) and a `weekStartsOn`
prop (0–6 for Sunday–Saturday) to `DatePicker` and `MonthCalendar`. Month
titles, abbreviated titles, weekday headings, the days’ numbers and each
day’s accessible name all come from `Intl` in that locale, in the Gregorian
calendar the grid is laid out in, and each calendar’s root marks its text
with the locale in a `lang` attribute. Headings use short names (e.g.
“Mon”), or narrow ones in the languages whose short names overflow a
column, such as Arabic, Thai and European Portuguese. The week starts on
the locale’s first day (Monday in `fr-FR`), or on the day the
`weekStartsOn` prop gives. A new `labels` prop on `DatePicker` renames the
arrows (`previousMonth`, `nextMonth`). Under `dir="rtl"`, a range’s rounded
ends now sit on the correct side.

The locale defaults to `'en-US'`, not the runtime’s, so a prerendered page
hydrates with the same text: pass it explicitly from your app’s i18n state
or the request’s `Accept-Language`. Pass `weekStartsOn` to avoid a mismatch
from a browser without `Intl.Locale` week info and a server that read the
locale’s first day. With no locale, a calendar renders as before, except:

- weekday headings are `Intl`’s short names, `Sun Mon Tue`, instead of
  `Su Mo Tu`, and screen readers skip them, since each day’s button names
  its weekday in full
- abbreviated titles (`useMonthAbbreviations` and
  `getMonthAbbreviationFromMonth`) spell September “Sep”, not “Sept”
- a title for a year before 1 carries its era (“January 2 BC”), as the day
  names already did
- each calendar’s root has `lang="en-US"`, because its text is English
  until you pass a `locale`: screen readers read it as English even on a
  page in another language, and that page’s `:lang()` styles no longer
  reach it

`getMonthNameFromMonth` and `getMonthAbbreviationFromMonth` now take an
optional locale as their second argument, defaulting to `'en-US'`.
