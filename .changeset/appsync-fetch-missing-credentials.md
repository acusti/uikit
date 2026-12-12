---
'@acusti/appsync-fetch': minor
---

`appsyncFetch` now rejects with an error naming the missing AWS
credentials, without sending the request, when neither the options nor the
environment provide both an access key ID and a secret access key.
