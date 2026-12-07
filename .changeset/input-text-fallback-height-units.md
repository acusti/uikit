---
'@acusti/input-text': patch
---

Fix support for `minHeight` and `maxHeight` strings in non-px CSS length
units (`8rem`, `20vh`, `calc(100vh - 4rem)`, `%`) in browsers that don’t
support `field-sizing` (e.g. Firefox < 152). The fix doesn’t apply to
browsers that support `field-sizing`, where those values already work
correctly. A percentage resolves against a parent with a definite height
and otherwise means no limit.

Two behaviors change in browsers that support `field-sizing`, so check for
either of these in your usage:

- A `style` prop’s `minHeight` or `maxHeight` now applies when the matching
  prop is unset. It used to be overwritten with `undefined`.
- A bare numeric string such as `maxHeight="90"` is now 90px. It used to be
  ignored as invalid CSS, so a textarea given one will now be clamped.
