---
'@acusti/textual': patch
---

`getInitials` keeps the first letter of a single word whose other initials
are digits (`'user123'` gives `'U12'`), and returns only the digits found,
or `''`, for a single word with no Latin letter instead of including
`'UND'`.
