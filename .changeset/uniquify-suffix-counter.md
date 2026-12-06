---
'@acusti/uniquify': patch
---

Fix a value that ends in the `suffix` and a counter getting the suffix a
second time. With `suffix: 'copy'` and only “section” and “section copy 2”
taken, “section copy 2” now gives “section copy 3” rather than “section
copy 2 copy 2”, as when duplicating a copy after the earlier copies were
deleted.
