---
'@acusti/uniquify': patch
---

Capitalized values now get the same treatment as lowercase ones when
uniquify decides whether a trailing number from 2 to 99 is part of the name
or a counter. If no other item has the same name, bare or with another
counter, the number is kept and a counter added: with only “Item 3” taken,
“Item 3” now gives “Item 3 2” rather than “Item 4”. With “Item” or “Item 2”
also taken, it gives “Item 4”.
