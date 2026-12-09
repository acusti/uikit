---
'@acusti/dropdown': minor
---

Move focus into an open menu, which now carries `aria-activedescendant`

A dropdown whose trigger has no text input (the generated button, a custom
trigger without one, or a `Menubar` item) now moves focus into its popup
when a click or a key opens it, as in the APG menu button example that uses
`aria-activedescendant`. The popup gets `tabindex="-1"` and carries
`aria-activedescendant` pointing at the highlighted item, so axe no longer
reports `aria-allowed-attr` on the trigger.

Closing the menu with focus in it (Escape, selecting an item, Tab) returns
focus to the trigger. Tab from the popup moves on past the dropdown, and
Shift+Tab stays on the trigger. Opening with `isOpenOnMount` or
`openOnHover` leaves focus where it is until the first key the menu
handles, which brings focus in from the trigger. A `Menubar` moves focus
into the menu it switches to only when focus is already in the bar.
Searchable dropdowns, a custom trigger with a text input, and
`hasItems={false}` dropdowns are unchanged.

What to look out for:

- `document.activeElement` is now the popup (`role="menu"`) while the menu
  is open, not the trigger. Keys fired at the trigger still work, but a
  test that asserts focus on the trigger after opening has to check the
  popup.
- `aria-activedescendant` is now on the popup, not the trigger, so code
  that reads it from the trigger has to read it from the popup.
- The dropdown now calls `preventDefault()` on the `mousedown` of a press
  on the trigger that opens the menu, so the browser doesn’t move focus
  back onto the trigger.
