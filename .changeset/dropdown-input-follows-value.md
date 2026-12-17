---
'@acusti/dropdown': minor
---

Show a new `value` in a searchable dropdown’s input

When the parent passes a new `value`, the input of a searchable dropdown
now shows its label, replacing any text the user typed or picked since, the
way a native `<select>` follows its value. A re-render with the same
`value` leaves typed text alone, and a label that resolves once its item
renders fills in too. A custom trigger’s own text input is unchanged.
