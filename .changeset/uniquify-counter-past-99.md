---
'@acusti/uniquify': patch
---

Fix uniquify’s counters above 99. Once “Item” through “Item 100” are taken,
uniquify now returns “Item 101” (not “Item 100 101”). A number of three or
more digits at the end of the value you pass in is still treated as part of
the name, so passing “Item 100” when it’s taken returns “Item 100 2”.
