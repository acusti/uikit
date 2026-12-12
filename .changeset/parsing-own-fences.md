---
'@acusti/parsing': patch
---

`parseAsJSON` now takes only the JSON’s own code fences off the `preamble`
and `postscript`, so another code block before or after the JSON keeps its
fences.
