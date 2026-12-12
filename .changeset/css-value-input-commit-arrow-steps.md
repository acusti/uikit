---
'@acusti/css-value-input': patch
---

Treat ↑/↓ steps as committed on Escape

Pressing Escape after stepping a value with ↑/↓ now keeps the stepped value
(and reverts any subsequent typed edit back to it), so under no
circumstances will Escape jump the value back past submitted steps.
