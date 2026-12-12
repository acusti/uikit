---
'@acusti/css-value-input': patch
---

Treat ↑/↓ steps as committed on Escape

Pressing Escape after stepping a value with ↑/↓ now keeps the stepped value
(and reverts any subsequent typed edit back to it), so Escape will not jump
the value back past submitted steps. Releasing ↑/↓ also no longer submits
values that couldn’t be stepped (such as non-numeric text or a value
already at `min`/`max`).
