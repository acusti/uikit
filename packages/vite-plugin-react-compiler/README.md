# @acusti/vite-plugin-react-compiler

[![Open on npmx.dev](https://npmx.dev/api/registry/badge/version/@acusti/vite-plugin-react-compiler)](https://npmx.dev/package/@acusti/vite-plugin-react-compiler)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/size/@acusti/vite-plugin-react-compiler)](https://npmx.dev/package/@acusti/vite-plugin-react-compiler)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/dependencies/@acusti/vite-plugin-react-compiler)](https://npmx.dev/package/@acusti/vite-plugin-react-compiler)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/downloads-month/@acusti/vite-plugin-react-compiler)](https://npmx.dev/package/@acusti/vite-plugin-react-compiler)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/updated/@acusti/vite-plugin-react-compiler)](https://npmx.dev/package/@acusti/vite-plugin-react-compiler)

`vite-plugin-react-compiler` is a [Vite][] plugin that runs [React
Compiler][] on your modules through [oxc-transform-react][], the native
Node bindings for oxc’s Rust port of the compiler, in place of the Babel
plugin. It was extracted from the build tooling of [Outlyne][], where it
runs in production.

`@vitejs/plugin-react` (6.1 and later) can run the same bindings with its
`compiler: true` option, and for a plain Vite and React app that may be all
you need. Use this plugin when your setup doesn’t run
`@vitejs/plugin-react`, such as React Router in framework mode, which runs
`@react-router/dev/vite` in its place, or when you want a version of the
bindings that has been checked against real code (see
[Bindings version](#bindings-version)).

[vite]: https://vite.dev
[react compiler]: https://react.dev/learn/react-compiler
[oxc-transform-react]: https://www.npmjs.com/package/oxc-transform-react
[outlyne]: https://outlyne.com

## Installation

```bash
npm install --save-dev @acusti/vite-plugin-react-compiler
```

It needs Vite 8 or later as a peer dependency.

## Quick Start

Add the plugin to your Vite config next to your other plugins:

```ts
// vite.config.ts
import reactCompiler from '@acusti/vite-plugin-react-compiler';
import { reactRouter } from '@react-router/dev/vite';
import { defineConfig } from 'vite';

export default defineConfig({
    plugins: [reactRouter(), reactCompiler()],
});
```

### Key Options

- **`include?`** (`FilterPattern`, default `/\.[jt]sx?$/`): Modules to
  compile.
- **`exclude?`** (`FilterPattern`, default `/[/\\]node_modules[/\\]/`):
  Modules to skip; wins over `include`.
- **`compiler?`** (`ReactCompilerOptions`): React Compiler options, by the
  same names as babel-plugin-react-compiler’s.
- **`compiler.reportDiagnostics?`** (`boolean`, default `false`): Prints
  what the compiler skipped, and why, as build warnings.
- **`compiler.panicThreshold?`**
  (`'none' | 'critical_errors' | 'all_errors'`, default `'none'`): Which
  diagnostics fail the build.
- **`memoize?`** (`boolean`, default `true`): Reuses the result for a file
  whose content hasn’t changed.

## Usage

### Where it runs

The plugin runs with `enforce: 'pre'`, the position where
`@vitejs/plugin-react` runs its own compiler pass, so it runs ahead of
ordinary plugins wherever you list it. It leaves JSX as written, so the
plugin that handles JSX and Fast Refresh downstream stays in charge of
them. oxc-transform-react strips TypeScript syntax itself, as the Babel
setup does with `@babel/preset-typescript`.

Module ids are filtered and cached by file path, without any `?query`
suffix Vite adds, so `include` and `exclude` never see a query.

### Errors and skipped code

A fatal compiler error, such as a parse failure, rejected options or a
diagnostic that `panicThreshold` escalates, fails the build with the
error’s location, as a Babel syntax error would. Otherwise, when the
compiler can’t compile a component or hook, it leaves that function as
written and the build goes on, as the Babel plugin does with
`panicThreshold: 'none'`.

Those bail-outs are silent by default. To see them, turn on
`reportDiagnostics`: each one is printed as a warning with its position and
a code frame. With `memoize` on, a file’s warnings are printed once per
distinct content, not once per environment. oxc’s own non-fatal diagnostics
are always printed as warnings.

```ts
import reactCompiler from '@acusti/vite-plugin-react-compiler';

reactCompiler({ compiler: { reportDiagnostics: true } });
```

The compiler has no diagnostic of its own for a few skips. The plugin warns
about those too, with “React Compiler skipped this function” and the
compiler’s reason, pointing at the start of the function. `panicThreshold`
never fails the build on them. The one you’re likeliest to meet is “Nested
mutable parameter capture”: a component or hook in which a nested
function’s parameter is both reassigned and read by a closure, as in this
event handler. Copy the parameter into a `const` to have it compiled.

```ts
const addTag = (name: string) => {
    name = name.trim();
    setTags((tags) => [...tags, name]);
};
```

The others are:

- “using or await using declaration”
- “TypeScript enum scope or capture”: an `enum` declared inside a nested
  block, or one with a member computed from the function’s own props or
  variables
- “JSX parameter default”: a JSX element or fragment as the default of a
  whole parameter, like `(icon = <Icon />) => …`

To leave a function uncompiled on purpose, put `'use no memo'` at the top
of its body. The plugin doesn’t warn that it was skipped, but
`reportDiagnostics` still prints any diagnostics the compiler has for it. A
react-hooks `eslint-disable` comment doesn’t opt a function out with the
default options, because the compiler checks hooks usage and dependencies
itself. With `environment.validateHooksUsage` or
`environment.validateExhaustiveMemoizationDependencies` turned off, a
comment that disables `react-hooks/exhaustive-deps` or
`react-hooks/rules-of-hooks` does opt the function out, or fails the build
with `panicThreshold` set to `'critical_errors'` or `'all_errors'`.

### Memoization dependencies

Like React Compiler main, and unlike babel-plugin-react-compiler@1.0.0, the
compiler skips a component or hook whose `useMemo` or `useCallback`
dependency list is missing a dependency or has an extra one, so its
memoization updates exactly as written. With `reportDiagnostics` on, it
reports “Found missing memoization dependencies” or “Found extra
memoization dependencies”, and with `panicThreshold` set to
`'critical_errors'` or `'all_errors'`, the build fails. To compile those
components with the dependencies the compiler infers instead, as the Babel
plugin does, turn the check off:

```ts
import reactCompiler from '@acusti/vite-plugin-react-compiler';

reactCompiler({
    compiler: {
        environment: { validateExhaustiveMemoizationDependencies: false },
    },
});
```

With the check off, a comment that disables `react-hooks/exhaustive-deps`
or `react-hooks/rules-of-hooks` also
[opts its function out](#errors-and-skipped-code).

### Bindings version

The plugin depends on an exact, vetted version of oxc-transform-react. The
bindings are on a fast 0.x release train that tracks React Compiler main.
Most of each release fixes bugs, as the Rust port catches up with the Babel
plugin, but a release can also start skipping, or failing the build on,
code that compiled before. So each new version is checked before a plugin
release ships it:

- a suite of tests pins the compiler fixes the plugin relies on, and the
  gaps upstream still has
- every JavaScript and TypeScript file in this repo and its dependencies is
  compiled with the old and new bindings, and the outputs are compared
- fixes are checked at runtime against the uncompiled code and
  babel-plugin-react-compiler@1.0.0

A release whose regressions outweigh its fixes is skipped for the next one
that fixes them. Regressions that ship anyway, and changes to what compiles
because the new behavior is correct, are called out in the plugin’s
changelog. To run a different version, force it with your package manager’s
`overrides` (npm, pnpm, bun) or `resolutions` (yarn).

## API Reference

### vitePluginReactCompiler

```ts
import type { Plugin } from 'vite';

export default function vitePluginReactCompiler(options?: Options): Plugin;
```

The default export. It returns a plugin with a `transform` hook.

### Options

```ts
import type { ReactCompilerOptions } from 'oxc-transform-react';
import type { FilterPattern } from 'vite';

type Options = {
    exclude?: FilterPattern;
    include?: FilterPattern;
    memoize?: boolean;
    compiler?: ReactCompilerOptions;
};
```

`Options` is exported as a type. `ReactCompilerOptions` comes from
oxc-transform-react and isn’t re-exported, so to type a `compiler` object
on its own, use `NonNullable<Options['compiler']>`.

- `include`, `exclude`: Vite [`createFilter`][createfilter] patterns for
  which modules get the compiler pass. `exclude` wins. Defaults
  `/\.[jt]sx?$/` and `/[/\\]node_modules[/\\]/`.
- `compiler`: passed to React Compiler as is, with the same names as
  [babel-plugin-react-compiler’s options][compiler options]:
  `compilationMode`, `panicThreshold` (default `'none'`), `target` (default
  `'19'`), `reportDiagnostics` (default `false`), `environment` flags and
  so on. Options that take a function can’t cross into the native bindings:
  a `logger` is ignored without an error, and a function for `sources`
  fails the transform with an opaque error from the bindings. `sources`
  takes an array of filename substrings instead, and an empty array turns
  compilation off for every file.
- `memoize`: caches each file’s result by a hash of its content, one entry
  per file, so multi-environment builds (such as React Router’s client and
  SSR builds) compile each file once. A failed transform isn’t cached.
  Default `true`.

[createfilter]:
    https://vite.dev/guide/api-plugin#filtering-include-exclude-pattern
[compiler options]:
    https://react.dev/reference/react-compiler/configuration

## Caveats

The Rust port of React Compiler and its oxc-transform-react bindings are
labeled experimental upstream. Check its output against the Babel plugin
before relying on it; the memo cache calls in the output (`_c(…)`, from
`react/compiler-runtime`) are easy to diff.

Because the Rust port tracks React Compiler main rather than the 1.0.0
release, it differs from babel-plugin-react-compiler@1.0.0 both ways. It
compiles some code the Babel plugin bails on: template-literal object keys,
conditionals inside try/catch, logical assignments like `??=`, and
functions with react-hooks `eslint-disable` comments. It skips some code
the Babel plugin compiles, such as components with
[mismatched memoization dependencies](#memoization-dependencies), or with a
[nested function’s parameter that is reassigned and read by a closure](#errors-and-skipped-code).
The repo’s upstream-tracking suite pins both kinds of difference and is
rerun on every bindings bump.

Measured at launch, on oxc-transform-react 0.142.0, in the Vite 8 and React
Router app this plugin was extracted from (987 source files), the Rust port
compiled every function the Babel plugin compiled, and more; the compiler
pass was about 16 times faster than Babel’s, and the full production build
went from 53 s to 21 s.
