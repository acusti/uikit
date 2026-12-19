# @acusti/vite-plugin-svg-react

[![Open on npmx.dev](https://npmx.dev/api/registry/badge/version/@acusti/vite-plugin-svg-react)](https://npmx.dev/package/@acusti/vite-plugin-svg-react)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/size/@acusti/vite-plugin-svg-react)](https://npmx.dev/package/@acusti/vite-plugin-svg-react)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/dependencies/@acusti/vite-plugin-svg-react)](https://npmx.dev/package/@acusti/vite-plugin-svg-react)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/downloads-month/@acusti/vite-plugin-svg-react)](https://npmx.dev/package/@acusti/vite-plugin-svg-react)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/updated/@acusti/vite-plugin-svg-react)](https://npmx.dev/package/@acusti/vite-plugin-svg-react)

`vite-plugin-svg-react` is a [Vite][] plugin that turns an SVG file
imported with `?react` into a typed React component. It takes the place of
[vite-plugin-svgr][] on Vite 8 and later: instead of running [SVGR][]
through Babel and esbuild, it writes each component module itself and
compiles it with Vite’s own oxc transform. On Vite 7 or earlier, use
vite-plugin-svgr.

The components render the same as SVGR’s, apart from
[eight SVGR bugs](#differences-from-svgr) fixed here. The plugin has no
dependencies; SVGO-style optimization with [OXVG][] is opt-in. It was
extracted from the build tooling of [Outlyne][], where it runs in
production.

In Outlyne’s production build, vite-plugin-svgr with SVGO adds about 685ms
and this plugin with OXVG about 60ms, which the measurement can’t tell from
zero. The [benchmark][] has the method and every sample.

[vite]: https://vite.dev
[vite-plugin-svgr]: https://github.com/pd4d10/vite-plugin-svgr
[svgr]: https://react-svgr.com
[oxvg]: https://github.com/noahbald/oxvg
[benchmark]:
    https://github.com/acusti/uikit/tree/main/packages/vite-plugin-svg-react/benchmark#readme
[outlyne]: https://outlyne.com

## Installation

```bash
npm install --save-dev @acusti/vite-plugin-svg-react
```

It needs Vite 8 or later as a peer dependency, and `@oxvg/napi` 0.0.10 or
later as an optional one, for the `optimize` option only. React isn’t a
dependency: the generated components import `react/jsx-runtime` (or
`react/jsx-dev-runtime` in dev) from your app.

An optional peer dependency isn’t installed for you, so install
`@oxvg/napi` yourself before you turn on `optimize`:

```bash
npm install --save-dev @oxvg/napi
```

## Quick Start

Add the plugin to your Vite config:

```ts
// vite.config.ts
import svgReact from '@acusti/vite-plugin-svg-react';
import { defineConfig } from 'vite';

export default defineConfig({
    plugins: [svgReact()],
});
```

Then import an SVG file with `?react`. The component spreads its props onto
the root `<svg>` element:

```tsx
import Logo from './logo.svg?react';

export function Header() {
    return <Logo width={32} height={32} role="img" />;
}
```

### Key Options

- **`svg.dimensions?`** (`boolean`, default `true`): `false` removes
  `width` and `height` from the root `<svg>`.
- **`svg.icon?`** (`boolean | number | string`, default `false`): Sets
  `width` and `height` to `1em` (`true`) or to the value you pass.
- **`svg.svgProps?`** (`Record<string, string>`): Default props for the
  root `<svg>`.
- **`optimize?`** (`boolean | OptimizeOptions`, default `false`): Runs each
  SVG through OXVG before it becomes a component; needs `@oxvg/napi`.
- **`optimize.exclude?`** (`FilterPattern`): SVGs to leave as written when
  `optimize` is on.

## Usage

### TypeScript

The package ships a `client.d.ts` that types `*.svg?react` imports as
`React.FC<React.SVGProps<SVGSVGElement>>`. Reference it from a `.d.ts` file
in your project, such as the `src/vite-env.d.ts` Vite’s templates create:

```ts
/// <reference types="@acusti/vite-plugin-svg-react/client" />
```

Or add it to `types` in your tsconfig, next to the other global types you
use, such as `vite/client`. A `types` list replaces TypeScript’s default
set rather than adding to it:

```json
{
    "compilerOptions": {
        "types": ["vite/client", "@acusti/vite-plugin-svg-react/client"]
    }
}
```

### How `optimize` changes ids

`optimize: true` runs OXVG’s default preset plus `prefixIds`. Ids are
minified and prefixed with the file’s base name and a 4-character hash of
its path relative to the Vite root, so they stay unique when several
components are on one page and come out the same on every machine:

```xml
<!-- src/icons/arrow.svg, as written -->
<linearGradient id="arrowGradient">…</linearGradient>
<path fill="url(#arrowGradient)" />

<!-- optimized -->
<linearGradient id="arrow-58f3_a">…</linearGradient>
<path fill="url(#arrow-58f3_a)" />
```

Every reference inside the file (`href="#…"`, `url(#…)`, `aria-labelledby`)
is rewritten to match. An id that nothing else in the file references is
removed, and which id becomes `a` depends on the order of references, so an
edit to the SVG can reassign it. So don’t reference an SVG’s inner ids from
outside it (app CSS, `getElementById`, an `aria-labelledby` on another
element). Put the id on the component instead, since props land on the root
`<svg>`, and reach inside by class:

```tsx
import Hero from './hero.svg?react';

export function Banner() {
    return <Hero id="hero-art" />;
}
```

```css
#hero-art .wheel {
    animation: spin 4s linear infinite;
}
```

To keep an SVG’s ids as written, `exclude` it, or run the preset without
`cleanupIds` (see [Customizing the job list](#customizing-the-job-list)).

### Customizing the job list

`optimize.jobs` is handed to OXVG’s `optimise` as is. It’s the complete
list of optimizations to run, not overrides on a preset, so
`{ jobs: { collapseGroups: true } }` runs that one job and nothing else. To
start from the default preset, build the list with OXVG’s `extend`, which
only adds; drop a job by leaving it out:

```ts
import svgReact from '@acusti/vite-plugin-svg-react';
import { extend } from '@oxvg/napi';

// the default preset, minus cleanupIds, with removeDesc removing every <desc>
const { cleanupIds, ...jobs } = extend('Default', {
    removeDesc: { removeAny: true },
});

svgReact({ optimize: { jobs } });
```

`jobs` is typed as `object` rather than OXVG’s `Jobs`, so that this
package’s types don’t depend on an optional package. To check a list you
write by hand, add `satisfies Jobs` (imported from `@oxvg/napi`):
`{ jobs: { collapseGroups: true } satisfies Jobs }`. OXVG also rejects a
job name it doesn’t know, so a misspelled job fails the build, naming the
key.

The plugin manages `prefixIds`. A job list with `cleanupIds` gets the same
per-file `prefixIds` as `optimize: true` unless it has its own, and a list
without `cleanupIds` isn’t prefixed. In a `prefixIds` of your own, a
`prefix` of `{ type: 'Default' }` resolves to that same per-file prefix, so
this is the default preset with class names prefixed too:

```ts
import svgReact from '@acusti/vite-plugin-svg-react';
import { extend } from '@oxvg/napi';

svgReact({
    optimize: {
        jobs: extend('Default', {
            prefixIds: {
                delim: '_',
                prefix: { type: 'Default' },
                prefixClassNames: true,
                prefixIds: true,
            },
        }),
    },
});
```

A `prefix` of `{ type: 'Prefix', prefix: 'app' }` or `{ type: 'None' }` is
left alone.

### What the default preset removes

- **Classes styled by the SVG’s own `<style>`:** `inlineStyles` folds each
  rule into a `style` attribute and drops the `class` it matched. That’s
  usually a generated name like `.cls-1`, but if your app’s CSS styles the
  same class, leave `inlineStyles` out.
- **`hidden` and other boolean attributes:** `removeUnknownsAndDefaults`
  removes `hidden` and `inert` from SVG elements whatever their value, and
  `removeEmptyAttrs` removes empty attributes such as `hidden=""` or
  `controls=""` on a `<video>` inside `<foreignObject>`. To keep them,
  leave `removeEmptyAttrs` out and set `unknownAttrs: false` on
  `removeUnknownsAndDefaults`.
- **Whitespace between `<tspan>` elements:** OXVG drops whitespace-only
  text between the children of a `<text>`, so
  `<tspan>A</tspan> <tspan>B</tspan>` renders “AB”. This happens with any
  job list, so `exclude` SVGs with text split across spans.

```ts
import svgReact from '@acusti/vite-plugin-svg-react';
import { extend } from '@oxvg/napi';

// the default preset, keeping boolean attributes
const { removeEmptyAttrs, removeUnknownsAndDefaults, ...jobs } =
    extend('Default');

svgReact({
    optimize: {
        jobs: {
            ...jobs,
            removeUnknownsAndDefaults: {
                ...removeUnknownsAndDefaults,
                unknownAttrs: false,
            },
        },
    },
});
```

### SVG files `optimize` rejects

The plugin’s own parser accepts markup that real SVG files contain but XML
doesn’t allow. OXVG’s parser runs first and is strict, so turning on
`optimize` narrows what builds. These fail the build, naming the file and
line, and build fine with `optimize` off:

- **A doctype that declares entities the root element uses**, as classic
  Illustrator (10 to CS4) wrote its namespaces:
  `unknown entity reference 'ns_extend'`.
- **An entity XML doesn’t define**, such as `&nbsp;`:
  `unknown entity reference 'nbsp'`. Without `optimize` it passes through
  as written.
- **An attribute with no value** (`<svg hidden>`), legal in HTML but not in
  XML: `expected '=' not '>'`. Without `optimize` it renders as
  `hidden=""`.

Normalize the file once (with `svgo` or any XML formatter), or `exclude`
it.

Two inputs crash OXVG instead (as of `@oxvg/napi` 0.0.10), taking the dev
server or build down with no error naming the file: path data with
coordinates after a `Z` and no command letter (`d="M0 0L1 1Z 2 2 3 3"`),
which OXVG runs out of memory on, and nesting on the order of 20,000 levels
deep. If Vite exits with no error after you add or change an SVG, `exclude`
that file. Browsers ignore coordinates after a `Z` with no command, so
deleting them doesn’t change the drawing.

### Differences from SVGR

Attribute conversion matches SVGR’s: presentation attributes to camelCase,
`class` to `className`, `xlink:*` and `xml:*` to their React prop names,
`data-*` and `aria-*` as they are, and `style` strings to objects. These
SVGR bugs are fixed:

1. CDATA sections are kept rather than dropped.
2. `px` values in a `style` attribute stay strings, so `line-height: 20px`
   doesn’t become a multiplier of 20, and `--gap: 6px` doesn’t become `6`.
3. A semicolon inside `url(…)` or a CSS comment doesn’t cut a style value
   short.
4. CSS comments in a `style` attribute are removed rather than left in as
   invalid CSS.
5. An attribute value with a double quote in it no longer produces invalid
   JSX.
6. Whitespace between the children of a text element is kept, so
   `<tspan>A</tspan> <tspan>B</tspan>` renders “A B” (but see
   [What the default preset removes](#what-the-default-preset-removes)).
7. A boolean attribute such as `hidden`, or `disabled` on HTML inside
   `<foreignObject>`, isn’t lost when its value is `""` or `0`.
8. A value becomes a number only when it round-trips, so `id="001"` stays
   `001` and the `<use href="#001">` that points to it still works.

### The JSX runtime in dev

When serving (`vite dev`), the plugin compiles components against
`react/jsx-dev-runtime`, and when building, against `react/jsx-runtime`,
the same as Vite does for your own components. This isn’t configurable.
Vite’s dependency scanner treats `.svg` imports as assets and never crawls
the components the plugin generates, so if they imported
`react/jsx-runtime` in dev, the optimizer could discover it in the middle
of the first request and re-optimize. In SSR (for example with
[@cloudflare/vite-plugin][]) that splits React into two copies and fails
the first cold request with errors like
`Cannot read properties of null (reading 'useContext')`.

As a further safeguard, SSR apps can list the React modules in the server
environment’s `optimizeDeps`:

```ts
// vite.config.ts
import svgReact from '@acusti/vite-plugin-svg-react';
import { defineConfig } from 'vite';

export default defineConfig({
    environments: {
        ssr: {
            optimizeDeps: {
                include: [
                    'react',
                    'react/jsx-runtime',
                    'react/jsx-dev-runtime',
                    'react-dom/server',
                ],
            },
        },
    },
    plugins: [svgReact()],
});
```

[@cloudflare/vite-plugin]:
    https://github.com/cloudflare/workers-sdk/tree/main/packages/vite-plugin-cloudflare

### Why `?react` and not an import attribute

TypeScript types a module by its specifier, so
`declare module '*.svg?react'` can give these imports a component type,
while an import attribute (`with { type: 'react' }`) is invisible to it.
Hosts are also required to throw on an attribute type they don’t know, and
Vite’s dev server passes your imports to the browser mostly as written. A
query suffix is Vite’s own convention for import transforms (`?url`,
`?raw`, `?inline`).

## API Reference

### vitePluginSVGReact

```ts
import type { Plugin } from 'vite';

export default function vitePluginSVGReact(options?: Options): Plugin;
```

`vitePluginSVGReact` checks its options when called and throws on any it
doesn’t support (see [Options](#options)). With `optimize` on, it loads
`@oxvg/napi` and checks the job list when Vite resolves its config, so a
missing package or a job list OXVG rejects fails before any SVG loads.

### Options

```ts
import type { FilterPattern } from 'vite';

type Options = {
    optimize?: boolean | OptimizeOptions;
    svg?: ComponentOptions;
};

type ComponentOptions = {
    dimensions?: boolean;
    icon?: boolean | number | string;
    svgProps?: Record<string, string>;
};

type OptimizeOptions = {
    exclude?: FilterPattern;
    include?: FilterPattern;
    jobs?: OptimizeConfig;
};

type OptimizeConfig = object;
```

All four are exported as types.

- `svg.dimensions`: `false` removes `width` and `height` from the root
  `<svg>`, and wins over `icon`. Default `true`.
- `svg.icon`: sets `width` and `height` to `1em` (`true`) or to the number
  or string you pass. Default `false`.
- `svg.svgProps`: extra props for the root `<svg>`, as strings. A value in
  braces, like `'{props.size}'`, is inserted as a JSX expression. Each one
  replaces an attribute of the same name, and props passed to the component
  override it.
- `optimize`: `true` runs OXVG’s default preset plus per-file `prefixIds`
  (see [How `optimize` changes ids](#how-optimize-changes-ids)). An object
  turns it on and narrows it. Default `false`.
- `optimize.include`, `optimize.exclude`: which SVGs to optimize, as a
  glob, a RegExp or an array of either, matched with Vite’s `createFilter`
  against the path relative to the Vite root (`icons/star.svg`). `exclude`
  wins. Excluded SVGs still become components, from their source as
  written. By default every SVG is optimized.
- `optimize.jobs`: the complete OXVG job list to run (see
  [Customizing the job list](#customizing-the-job-list)). Default: OXVG’s
  default preset.

The `svg` options use SVGR’s names, with the same meaning; SVGR’s other
options aren’t supported. The module the plugin generates is fixed: a typed
component that spreads its props onto the root `<svg>`, as the default
export. Any other option throws when the plugin is called, rather than
being ignored. Most of SVGR’s have a replacement:

- `ref`: not needed on React 19, where `ref` is a regular prop that the
  props spread passes to the `<svg>`
- `memo`: wrap the component where you use it (`memo(Icon)`)
- `exportType`, `namedExport`: the default export is the only one, and the
  only one `client.d.ts` types
- `typescript`: the module is compiled right away, so it had no visible
  effect
- `svgoConfig`: `optimize`, in OXVG’s terms rather than SVGO’s
- `jsxRuntime`, `expandProps`, `titleProp`, `descProp`,
  `replaceAttrValues`, `plugins`, `template`: not supported

Moving from vite-plugin-svgr, or from this plugin’s SVGR-based 0.1 release:
the old `svgrOptions` key throws with a message pointing here. Move `icon`,
`svgProps` and `dimensions` under `svg` and drop the rest.
