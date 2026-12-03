---
'@acusti/dropdown': minor
---

Submit an item pressed with the mouse from the click that ends the press

A popover with `popover="auto"` that `onSubmitItem` shows now stays open in
browsers that run popover light dismiss on `click` (Chrome 158 does). That
includes a popover opened by an item’s own `popovertarget` button when the
press lands beside the button. Such a popover used to close again as soon
as it opened, because the dropdown submitted during the `mouseup` and the
click that followed dismissed it.

A press released on an item now submits from the click that ends the press.
When no click follows, it submits a task after the `mouseup`. Keyboard
submits are unchanged.

What to look out for:

- `onSubmitItem` runs after the `mouseup` has finished dispatching, so
  calling `preventDefault()` or `stopPropagation()` on the payload’s
  `event` has no effect, and its `currentTarget` is `null`.
- A test that fires `mouseUp` on an item without a `click` now sees the
  submit a task later. Fire the `click` too (as a browser does, and as
  `@testing-library/user-event` does) to keep it synchronous, or wait for
  it.
