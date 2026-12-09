---
'@acusti/vite-plugin-svg-react': patch
---

Fix code injection through SVG attribute names. A crafted name such as
`a{…}b="x"` ended up in the generated component module verbatim, where it
ran as JavaScript. This affected any SVG the optimizer doesn’t process. If
you import SVGs you didn’t write, such as an icon pack or a designer’s
export, upgrade.

Generation now fails with
`Invalid SVG in <file>: "<name>" isn’t a valid attribute name` for a name
that isn’t a valid JSX attribute name. An SVG that built before still
builds, unless one of its attribute names contains characters JSX reads as
code. Namespaced names (`xlink:href`, `inkscape:label`), `data-*`, `aria-*`
and non-ASCII names convert as before.
