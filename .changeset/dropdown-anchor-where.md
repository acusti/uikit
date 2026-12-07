---
'@acusti/dropdown': patch
---

The rules that make the trigger the body’s anchor (and, with a label, move
the anchor from the label to the trigger) now have zero specificity, so an
`anchor-name` rule of your own on the trigger or the label wins over them.
Which element anchors the body is unchanged.
