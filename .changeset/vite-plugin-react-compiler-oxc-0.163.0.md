---
'@acusti/vite-plugin-react-compiler': minor
---

Bump oxc-transform-react to 0.163.0

- **react-hooks `eslint-disable` comments no longer opt a component or hook
  out of compilation.** Add `'use no memo'` to any that depend on being
  left alone. With `validateHooksUsage` or
  `validateExhaustiveMemoizationDependencies` turned off, comments that
  disable `exhaustive-deps` or `rules-of-hooks` still opt out.
- **One new skip, which reports no diagnostic:** a component or hook in
  which a nested function’s parameter is both reassigned and read by a
  closure, like `name = name.trim(); setTags((tags) => [...tags, name])` in
  an event handler, is left uncompiled. Copy the parameter into a `const`
  to get it memoized again.
- Fixes compiled output that threw at runtime (a `TypeError` reading a
  property of `null`, or a `ReferenceError` from a `useMemo` result) or
  kept a stale value, and several inputs that failed the build under
  `panicThreshold`.
- Now compiles components and hooks that use `??=`, `||=` or `&&=`, that
  use `++` on a ref inside `??` or a ternary (`id ?? nextId.current++`), or
  that pass a ref from props to `ref`. With `panicThreshold` set, a
  function using a logical assignment can now fail the build over a
  violation the compiler didn’t reach before.
