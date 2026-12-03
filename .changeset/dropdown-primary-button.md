---
'@acusti/dropdown': patch
---

Fix a right or middle press opening a dropdown or choosing an item

A right or middle press on a dropdown’s trigger no longer opens it (a right
press opens only the page’s context menu), a right or middle press released
on an item no longer submits it, and a right or middle press on an open
dropdown’s trigger leaves it open. The `onMouseDown` and `onMouseUp` props
are still called for every button.
