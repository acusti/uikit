---
'@acusti/date-picker': patch
---

The previous and next month arrows are now drawn with a small SVG chevron
in place of the ‹ and › characters, in the same spot and in the arrows’
`color`, mirrored under `dir="rtl"` so each points outward. If you replaced
the arrows’ `::after` `content` with your own glyph, start that rule with
`all: unset`, so the chevron’s size, mask and rotation don’t apply to it.
