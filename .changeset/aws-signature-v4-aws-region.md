---
'@acusti/aws-signature-v4': minor
---

When no `region` is passed and the URL names none (e.g. an AppSync custom
domain), the region now comes from `AWS_REGION`, and `REGION` and
`AWS_REGION` are read on each call rather than once at import.
