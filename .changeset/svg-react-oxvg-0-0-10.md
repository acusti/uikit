---
'@acusti/vite-plugin-svg-react': minor
---

The `optimize` option now requires `@oxvg/napi` 0.0.10 or later, which
brings in a couple of important fixes to how it transforms SVGs during
optimization. OXVG 0.0.10 also changed the shape of its job parameters, so
a job list you build yourself needs updating: a job that took
`{ field0: true }` now takes `true` (`collapseGroups: true`), a `prefixIds`
prefix is `{ type: 'Prefix', prefix: 'app' }`, and named options are plain
strings, as in `extend('Default')` and `minifyStyles: { usage: 'True' }`.
OXVG now also rejects a job name it doesn’t recognize, so a misspelled job
fails the build, naming the key, rather than being skipped.
