---
'@acusti/uniquify': minor
---

**Breaking:** `isSuffixOptional` is replaced by `forceSuffix`, and by
default the `suffix` is only added to a value that’s taken. With
`suffix: 'copy'`, a free “Chipmunk” gives “Chipmunk”; a taken one gives
“Chipmunk copy”, then “Chipmunk copy 2”. Pass `forceSuffix: true` to add
the suffix to a free value too. Where you pass `isSuffixOptional: true`,
remove it: that is now the default.

A value that ends in a number keeps it as part of the name, with the suffix
after it: with “Ticket Receipt 2” taken, it gives “Ticket Receipt 2 copy”,
whether or not “Ticket Receipt” is taken too, and with `identify1AsCounter`
as well.
