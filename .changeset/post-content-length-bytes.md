---
'@acusti/post': patch
---

Bodies with non-ASCII characters are now sent whole, because the default
`content-length` header counts bytes rather than characters.
