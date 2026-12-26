---
'@acusti/dropdown': minor
---

A dropdown’s body now stays with its trigger, even if the page’s CSS resets
the trigger, e.g. with `button { all: unset }`. To anchor the body to
something else, set `position-anchor` on `.uktdropdown-body` instead (see
Placement in the README).

Note: this means that existing `anchor-name` rules set on the trigger may
no longer apply. Instead of setting `anchor-name` on the trigger, set
`position-anchor` on `.uktdropdown-body`.
