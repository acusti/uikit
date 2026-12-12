---
'@acusti/dropdown': patch
---

The disclosure chevron on items that open a submenu now has the specificity
of `.uktdropdown-body ::after` (0,1,1), so a consumer’s own rule for an
item’s `::after` can restyle or remove it; it looks the same by default.
