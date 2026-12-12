---
'@acusti/appsync-fetch': minor
---

`appsyncFetch` now rejects with an error naming the missing AWS
credentials, without sending the request, when it has no access key ID and
secret access key to sign with. Those come from the options, or, when the
options leave out `accessKeyId`, from `AWS_ACCESS_KEY_ID` and
`AWS_SECRET_ACCESS_KEY`.
