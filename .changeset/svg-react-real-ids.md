---
'@acusti/vite-plugin-svg-react': minor
---

`.svg?react` modules now keep the id Vite resolves them to, such as
`/src/icon.svg?react`, instead of a `\0vite-plugin-svg-react:` virtual id.
Other plugins’ hooks that skip `\0`-prefixed ids now see these modules, and
code that matched the old prefix needs to match `.svg?react` instead.
Chunks that contain only SVG components now get sourcemaps, and unminified
output no longer embeds each SVG’s absolute path.
