---
'@acusti/use-keyboard-events': patch
---

A handler with a fractional `priority` (e.g. `0.5`) now runs, at the
priority of the nearest whole number, and a `priority` of `NaN` is treated
as the default of 0.
