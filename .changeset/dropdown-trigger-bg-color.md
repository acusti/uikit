---
'@acusti/dropdown': minor
---

Adds two custom properties for the dropdown trigger’s colors:
`--uktdd-trigger-bg-color` for its background, and `--uktdd-trigger-color`
for its text. If you only set the background color, the text will be black
or white, depending on which contrasts more with the background (via
`contrast-color()`).

If neither is set, nothing changes. Note that they use container style
queries (Baseline 2026). A dropdown nested in another’s body doesn’t
inherit them, and a custom trigger gets the colors if it has the
`uktdropdown-trigger` class.
