---
'@acusti/dropdown': patch
---

Open a dropdown and choose an item with the primary mouse button only

A right press on a dropdown’s trigger now opens only the page’s context
menu, and a right or middle press released on an item no longer submits it.
The `onMouseDown` and `onMouseUp` props are still called for every button.
