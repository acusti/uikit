---
'@acusti/post': patch
---

For a 4xx or 5xx response whose JSON has a GraphQL `errors` array, the
thrown error now reads `Received <status> response: <message>`, with each
GraphQL error’s message on its own line.
