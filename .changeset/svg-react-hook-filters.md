---
'@acusti/vite-plugin-svg-react': patch
---

Improve build performance by declaring filters on the plugin’s `resolveId`
and `load` hooks, so that Rolldown only calls them for `.svg?react`
imports.
