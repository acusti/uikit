---
'@acusti/uniquify': patch
---

Fix copies numbered past 99 getting the suffix a second time. With
`suffix: 'copy'` and “Item copy 100” taken, “Item copy 100” now gives “Item
copy 101” rather than “Item copy 100 copy”. A number of up to 15 digits
right after the suffix is always a counter, the one exception to a trailing
number of three or more digits being part of the name.
