---
'@acusti/dropdown': patch
---

Align a labelled dropdown’s body with the trigger, not the label

The body now starts at the trigger’s edge, as it does without a label, and
centers on the trigger when it fills the space above or below. If you
offset a labelled dropdown’s body to line it up with its trigger, remove
the offset. In a `Menubar`, a labelled menu still opens under its title.
