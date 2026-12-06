---
'@acusti/dropdown': patch
---

Fix a press that starts off but ends on a button in an item

A press released on a button item, or on an item’s one button, now clicks
that button even when the press began somewhere else (on the trigger,
another item, or the item’s padding).
