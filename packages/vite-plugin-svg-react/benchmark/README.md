# Build benchmark: 0.7.0 against vite-plugin-svgr

How much build time `@acusti/vite-plugin-svg-react` 0.7.0 takes next to
`vite-plugin-svgr` 5.2.0, measured on December 19, 2026 against the 153
SVGs that [Outlyne](https://outlyne.com) imports as components. This
directory holds the scripts that took the measurements and every sample
they recorded.

## Results

1. **In a whole production build, the plugin’s SVG work is too small to
   measure.** Outlyne’s build takes 12.6s with no SVG work at all.
   vite-plugin-svgr with SVGO adds 685ms to that. This plugin with OXVG
   adds about 60ms, which the measurement can’t tell from zero. That
   removes about 90% of what svgr’s SVG step costs.
2. **A build of only the SVGs takes about half as long**: 210ms against
   381ms unoptimized, 235ms against 514ms optimized. Most of that time is
   Vite starting up, which both pay.
3. **In a dev server, transforming the 153 modules takes a third as long**:
   112ms against 344ms unoptimized, 145ms against 515ms optimized.
4. **Output size is the same** to within 0.4%.

## What was measured

| Measurement           | Builds                                        | Compares                                       |
| --------------------- | --------------------------------------------- | ---------------------------------------------- |
| Full application      | Outlyne’s real production build, client + SSR | this plugin, svgr, and a stub with no SVG work |
| Isolated SVG build    | the 153 SVGs alone, in Vite library mode      | five pipelines, with and without optimization  |
| Dev server transforms | the 153 modules through a Vite dev server     | four pipelines, with and without optimization  |

Outlyne is a private application, so its SVGs and source are not here. The
isolated and dev-server scripts run on any project’s SVGs
([Running it yourself](#running-it-yourself)). The full-application scripts
can only run inside Outlyne’s repository, and are included as a record of
the method.

### Machine and versions

Apple M1, 16 GB, macOS (Darwin 27.2.0), on AC power. Node 26.13.1, Bun
1.4.5, Vite 8.4.0.

- **Compared:** `@acusti/vite-plugin-svg-react` 0.7.0 with `@oxvg/napi`
  0.0.10; `vite-plugin-svgr` 5.2.0 with `@svgr/core`, `@svgr/plugin-jsx`
  and `@svgr/plugin-svgo` 8.1.0, whose own SVGO is 3.3.5; SVGO 4.1.0
  installed separately.
- **Isolated harness:** React 19.3.1, `@vitejs/plugin-react` 6.3.0. Exact
  versions of everything are in [`package.json`](package.json) and
  [`bun.lock`](bun.lock).
- **Application:** React 19.3.0, React Router 8.3.1, the Cloudflare Vite
  plugin 1.70.2 and `@acusti/vite-plugin-react-compiler` 0.12.0.

On Vite 8 both SVG plugins compile JSX with Oxc, so none of this compares
Oxc with esbuild.

### Pipelines

| Variant           | Pipeline                                                                         |
| ----------------- | -------------------------------------------------------------------------------- |
| `acusti`          | `@acusti/vite-plugin-svg-react`, optimization off                                |
| `svgr`            | `vite-plugin-svgr`, automatic JSX runtime, optimization off                      |
| `acusti-optimize` | `@acusti/vite-plugin-svg-react`, `optimize: true` (OXVG)                         |
| `svgr-optimize`   | `vite-plugin-svgr` + `@svgr/plugin-svgo`, using its own SVGO 3                   |
| `svgr-svgo4`      | `vite-plugin-svgr` with a custom SVGR plugin calling separately installed SVGO 4 |

Every optimized configuration keeps `viewBox`, cleans up and prefixes IDs,
and leaves class names unprefixed. The presets are not the same algorithms.
SVGO 3’s default preset removes `viewBox`, so its configuration turns that
pass off; SVGO 4’s preset doesn’t have the pass, so it keeps `viewBox` by
default. `svgr-svgo4` is a separately configured comparison, not what
`@svgr/plugin-svgo` runs.

## Full application build

The application’s real Vite configuration, with exactly one plugin swapped
per variant and SVG optimization on for all of them. The build covers React
Router, Cloudflare, React Compiler, stylesheets and assets, for a client
and an SSR bundle: 4,276 and 6,520 modules, with 352 `.svg?react` imports
of the 153 SVGs.

The third variant, **stub**, replaces the SVG plugin with a filtered `load`
hook that turns every `.svg?react` import into
`export default function SVG() { return null; }` without reading the file.
Its build is the application with no SVG work, so a pipeline’s time above
it is what that pipeline’s SVG step costs.

Two warmup rounds and twenty measured rounds, each round building all three
variants one after another in rotating order: 66 builds. The time is the
wall time of the whole build command, in a new process each time. The
client and SSR columns are the times Vite reports for each bundle, which it
rounds to 10ms.

| Variant                     |  median | range          | client median | SSR median |
| --------------------------- | ------: | -------------- | ------------: | ---------: |
| stub (no SVG work)          | 12.565s | 12.357–13.270s |        5.505s |     5.290s |
| this plugin 0.7.0 + OXVG    | 12.660s | 12.191–15.884s |        5.590s |     5.335s |
| `vite-plugin-svgr` + SVGO 3 | 13.404s | 12.853–14.142s |        5.870s |     5.530s |

The comparisons are **round-paired**: each build against another variant’s
build in the same round, seconds apart, so slow drift in the machine’s load
cancels. Each cell is the median of the twenty paired differences, with a
bootstrap 95% interval (10,000 resamples of the rounds).

| Comparison                        | whole build     | client          | SSR             | rounds |
| --------------------------------- | --------------- | --------------- | --------------- | -----: |
| svgr’s cost above the stub        | 685ms (610–821) | 335ms (315–380) | 240ms (145–340) |  20/20 |
| this plugin’s cost above the stub | 60ms (−139–193) | 70ms (35–105)   | 50ms (−40–85)   |  11/20 |
| this plugin’s saving against svgr | 765ms (570–890) | 275ms (250–355) | 205ms (170–275) |  19/20 |
| …as a share of svgr’s build       | 5.7% (4.3–6.6%) | 4.7% (4.3–5.9%) | 3.7% (3.1–4.9%) |        |

- **svgr’s SVG step costs about 685ms** of a 13.4s build, about 5%.
- **This plugin’s costs about 60ms.** The interval crosses zero, and the
  plugin’s build beat the stub’s in 9 of the 20 rounds. The client build on
  its own does resolve a cost: 70ms (35–105ms).
- **So the plugin removes about 90% of svgr’s SVG cost.** Per round, its
  saving over svgr’s cost above the stub has a median of 91% (77–117%; it
  goes above 100% where noise put the plugin’s build under the stub’s).
- The median saving against svgr (765ms) is not the difference of the two
  costs above the stub (685 − 60). Each is a median of its own twenty
  differences, and medians don’t subtract.

All three variants transformed the same number of modules. Their output
differs, as it should: the stub renders nothing, and SVGO’s output differs
from OXVG’s.

### A second run, against 0.6.2

An earlier run the same day used an older commit of the application (4,230
client and 6,464 SSR modules, the same 153 SVGs) and, in place of the stub,
version 0.6.2 of this plugin. It is a second measurement of the saving
against svgr.

| 0.7.0 against | saving | share of the other build | rounds faster | interval (saving) |
| ------------- | -----: | -----------------------: | ------------: | ----------------- |
| svgr          |  617ms |                     4.8% |       20 / 20 | 545–715ms         |
| 0.6.2         |   46ms |                     0.4% |       12 / 20 | −26 to 146ms      |

Medians: 12.475s for 0.7.0, 12.583s for 0.6.2, 13.096s for svgr. 0.7.0 and
0.6.2 don’t differ measurably, in this run or in a first attempt on a
busier machine (0.6.2 ahead by 53ms, interval −133 to 156ms; svgr behind by
615ms, 19 of 20 rounds). 617ms and the 765ms above are the same quantity on
two commits, and their intervals overlap.

### Noise and outliers

A 13-second build on a laptop is noisy. Every run has a few slow builds
from background work (Spotlight, media analysis), such as the plugin’s
15.9s build in the table above.

- **Nothing was dropped.** Any rule for dropping samples would have been
  chosen after seeing them. The tables report medians and leave means out,
  since means are what outliers pull.
- **The runs started on a quiet machine.** The first build waited for a
  full minute at 80% idle or more. That wait was a shell loop around the
  scripts here, which don’t wait themselves. The busier first attempt is in
  the `-run1` directories.
- **Dropping outlier rounds doesn’t change the result.** As a check only,
  `analyze-full-app.mjs` also drops every round in which any build is above
  its variant’s upper quartile plus 1.5 times the interquartile range. That
  leaves 17 rounds: svgr costs 680ms above the stub (610–825), the plugin
  24ms (−156–178). In the second run it leaves 18, and the saving against
  svgr is 610ms (529–715).
- **Compare within a run, not across runs.** Absolute times move by half a
  second between runs with the machine’s state.
- **The intervals describe these twenty rounds on this machine.** They are
  not a guarantee for another machine or another application.

The stub is a floor for SVG work, not a build without a plugin: it still
resolves and loads 153 modules, and the application still renders its
(empty) components.

## Isolated SVG build

A generated entry re-exports all 153 components, and Vite builds it in
library mode with React external and minification off. Seven warmup and
twenty measured builds per variant, interleaved in rotating order. Each
build is a new Node process running the Vite CLI, so the time includes
process startup, loading the configuration and plugins, transforming,
bundling and writing the output. Filesystem caches are warm.

| Pipeline           |  median | stddev | svgr / this plugin | minified + gzip (bytes) |
| ------------------ | ------: | -----: | -----------------: | ----------------------: |
| this plugin        | 210.4ms |    1.6 |                    |                  33,849 |
| svgr               | 381.0ms |    6.2 |              1.81× |                  33,847 |
| this plugin + OXVG | 235.4ms |    5.1 |                    |                  28,401 |
| svgr + SVGO 3      | 513.7ms |    7.8 |              2.18× |                  28,507 |
| svgr + SVGO 4      | 539.4ms |    7.2 |              2.29× |                  28,491 |

Ratios are against this plugin with the same optimization setting. svgr was
slower in all twenty rounds of each comparison. The first attempt, on a
busier machine, ran every pipeline 5–8% slower and gave 1.86×, 2.22× and
2.34×.

**These ratios understate the difference in SVG work**, because most of
each build is startup that both pipelines share. A build of an entry with
no SVGs took about 194ms for either plugin when it was measured on 0.6.2
(that run isn’t included here). The dev-server measurement below leaves the
startup out.

After timing, the harness checks that each variant emitted identical bytes
on every build, imports each bundle, and server-renders every component to
confirm it produces an `<svg>` root. All five bundles exported all 153
components with every `viewBox` intact. These are smoke checks, not pixel
comparisons. Sizes come from a separate, untimed minified build per
variant, gzipped at level 9.

## Dev server transforms

Each sample starts a Vite dev server in middleware mode in a new process
and calls `transformRequest` once for each of the 153 `.svg?react` modules,
as a cold first page load would. Three warmup and twenty measured rounds
per variant, interleaved in rotating order.

| Pipeline           | 153 transforms, median | range         | server startup |
| ------------------ | ---------------------: | ------------- | -------------: |
| this plugin        |                112.1ms | 102.8–144.2ms |         50.4ms |
| svgr               |                344.1ms | 308.5–651.9ms |         50.2ms |
| this plugin + OXVG |                144.5ms | 130.3–171.3ms |         56.1ms |
| svgr + SVGO 3      |                515.3ms | 460.1–878.9ms |         49.9ms |

svgr takes 3.1× as long unoptimized and 3.6× optimized. Its time includes
loading Babel and SVGR on the first transform, which a dev server pays once
per start. This run didn’t wait for a quiet machine or record its load, and
svgr’s maximums show it; the medians are the numbers to read.

## Files

| File                                                                   | What it is                                              |
| ---------------------------------------------------------------------- | ------------------------------------------------------- |
| `prepare.mjs`                                                          | copies a project’s `?react` SVGs into a run directory   |
| `bench.mjs`, `vite.config.mjs`                                         | the isolated build benchmark                            |
| `dev-bench.mjs`, `dev-sample.mjs`                                      | the dev-server benchmark                                |
| `bench-full-app.mjs`, `vite.full-app.config.mjs`, `share-app-vite.mjs` | the full-application benchmark (Outlyne only)           |
| `analyze-full-app.mjs`                                                 | the paired comparisons and intervals for a full-app run |
| `results/isolated/`, `results/isolated-run1/`                          | isolated summary and every sample                       |
| `results/dev-server/`                                                  | dev-server samples and summary                          |
| `results/full-app-floor/`                                              | the run with the stub: summary, samples, analysis       |
| `results/full-app-versions/`, `results/full-app-versions-run1/`        | the run against 0.6.2, and its first attempt            |

Each `results.json` records the environment, the resolved versions and the
summary statistics; each `samples.json` has every build, warmups included.
`analysis.json` is what `node analyze-full-app.mjs results/<run>` writes,
and every paired figure in this document comes from it.

Left out of the data, because Outlyne’s repository is private: its commit
hashes and the list of files that import the SVGs. The corpus manifest
keeps each SVG’s path, size and SHA-256.

The recorded manifests count 355 import sites and describe the selection as
string literals. Six of those were in comments. `prepare.mjs` now reads
only real imports, and selects the same 153 files from the same commit,
with the same corpus hash, from 349 import sites.

## Running it yourself

The isolated and dev-server benchmarks run on any project that imports SVGs
with `?react`. Use a run directory outside your project, so the benchmark’s
pinned install can’t touch your lockfile.

```sh
node prepare.mjs /path/to/project /path/to/run --scan src --alias '~/=src'
cd /path/to/run
bun install --frozen-lockfile --ignore-scripts
node bench.mjs
node dev-bench.mjs
```

`prepare.mjs` finds imports of `.svg?react` files (static, re-exported and
dynamic, comments excluded) in non-test JS and TS files under `--scan`
(default: the whole project), resolves relative paths and any `--alias`
prefixes, and copies the SVGs it finds into the run directory with the
harness and its lockfile. It writes `corpus.json` (the import sites, each
file’s hash and a hash of the whole corpus) and an `entry.tsx` that
re-exports every component. The inputs are frozen before timing starts.

`bench.mjs` writes `results.json`, `samples.json` and one `rendered-*.json`
per variant, holding each component’s server-rendered markup.
`dev-bench.mjs` writes `dev-samples.json`. The recorded corpus was prepared
with `--scan packages/main/app --alias '~/=packages/main/app'`.

The full-application benchmark ran from an install of this directory’s
`package.json` beside the scripts:

```sh
node share-app-vite.mjs /path/to/app
node bench-full-app.mjs /path/to/app
node analyze-full-app.mjs full-app
```

`share-app-vite.mjs` links the benchmark install’s Vite to the
application’s, so the comparator plugins use the Vite instance the
application has already loaded instead of paying for a second copy; the
wrapper configuration asserts that they do. The wrapper imports the
application’s configuration and replaces the one plugin named
`vite-plugin-svg-react`. `bench-full-app.mjs` removes `SENTRY_AUTH_TOKEN`
from the environment, so no build uploads source maps.
