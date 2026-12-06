---
'@acusti/uniquify': patch
---

Capitalized values now get the same treatment as lowercase ones when
uniquify decides whether a trailing number from 2 to 99 is part of the name
or a counter. If no other item has the same name, bare or with another
counter, the number is kept and a counter added: with only “Frame 3” taken,
“Frame 3” now gives “Frame 3 2” rather than “Frame 4”. With “Frame” or
“Frame 2” also taken, it still gives “Frame 4”.
