---
'@acusti/dropdown': minor
---

Show a new `value` in a searchable dropdown’s input

When the parent passes a new `value`, or the label of `value` changes, the
input of a searchable dropdown now shows the label, replacing any text the
user typed or picked since, the way a native `<select>` follows its value.
A label that resolves once its item renders fills in too. Any other
re-render leaves typed text alone. A custom trigger’s own text input is
unchanged.
