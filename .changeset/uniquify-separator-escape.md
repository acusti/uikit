---
'@acusti/uniquify': patch
---

Treat `separator` and `suffix` as literal text, whatever characters they
contain. A separator with a character that’s special in regular
expressions, such as `+`, `|` or `.`, threw “Invalid regular expression” or
produced the wrong value, and a `$` in either could be expanded as a
replacement pattern.
