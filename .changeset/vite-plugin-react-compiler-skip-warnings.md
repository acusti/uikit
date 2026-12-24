---
'@acusti/vite-plugin-react-compiler': minor
---

`reportDiagnostics` now also warns about functions the compiler skips
without a diagnostic, such as a component with a `using` declaration, or
one whose event handler reassigns a parameter that a closure also reads.
You may see new warnings if you have it on. They never fail the build, even
with `panicThreshold` set.
