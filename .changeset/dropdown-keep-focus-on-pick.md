---
'@acusti/dropdown': minor
---

After you pick an item in a searchable dropdown, with the keyboard or the
mouse, the focus stays in its input with the picked label selected, so Tab
and Shift+Tab continue from the field, and ↑/↓ or Enter reopen the list. A
pick by touch or stylus leaves the input unfocused, so an on-screen
keyboard stays down. Typing into the closed input, Space included, reopens
the list at the match for the text typed. The same applies to a custom
trigger that holds a text input.

Typing now reaches the dropdown through an `onChange` on its root element,
so if a custom trigger’s input calls `event.stopPropagation()` in its
`onChange`, typing no longer opens the list or highlights the match.
