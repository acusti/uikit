<picture>
    <source media="(prefers-color-scheme: dark) and (color-gamut: p3)" srcset="https://raw.githubusercontent.com/acusti/uikit/main/wordmark.svg#dark-p3">
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/acusti/uikit/main/wordmark.svg#dark">
    <source media="(color-gamut: p3)" srcset="https://raw.githubusercontent.com/acusti/uikit/main/wordmark.svg#p3">
    <img alt="uikit wordmark" src="https://raw.githubusercontent.com/acusti/uikit/main/wordmark.svg">
</picture>

# UIKit

[![Build and Test results](https://img.shields.io/github/actions/workflow/status/acusti/uikit/node.js.yml?branch=main&style=for-the-badge)](https://github.com/acusti/uikit/actions/workflows/node.js.yml)
[![Top language](https://img.shields.io/github/languages/top/acusti/uikit?style=for-the-badge)](https://github.com/acusti/uikit/search?l=typescript)
[![Commits per month](https://img.shields.io/github/commit-activity/m/acusti/uikit?style=for-the-badge)](https://github.com/acusti/uikit/pulse)

_UI toolkit monorepo containing React components and hooks, utilities for
parsing and matching text (including a forgiving JSON parser for LLM
output), Vite plugins, and more. Developed for [Outlyne][], where every
package not in maintenance mode runs in production._

Each actively developed package has a page with live examples at
[uikit.acusti.ca][], and the React components have stories in the
[Storybook instance][].

[uikit.acusti.ca]: https://uikit.acusti.ca/
[outlyne]: https://outlyne.com

## Packages

Actively developed packages are grouped by the role they play in building a
React app. Packages in maintenance mode are listed after them.

### Interface

_Components people touch, and the keyboard layer under them_

| NPM Package Name                    | Version                                                                                                                                     | Description                                                                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| **[@acusti/dropdown][]**            | [![version](https://npmx.dev/api/registry/badge/version/@acusti/dropdown)](https://npmx.dev/package/@acusti/dropdown)                       | React component that renders a dropdown with a trigger, plus search, keyboard access and submenus          |
| **[@acusti/date-picker][]**         | [![version](https://npmx.dev/api/registry/badge/version/@acusti/date-picker)](https://npmx.dev/package/@acusti/date-picker)                 | React component that renders a date picker with range support                                              |
| **[@acusti/input-text][]**          | [![version](https://npmx.dev/api/registry/badge/version/@acusti/input-text)](https://npmx.dev/package/@acusti/input-text)                   | React component that renders a semi-controlled text input with `multiLine` and `selectTextOnFocus` support |
| **[@acusti/css-value-input][]**     | [![version](https://npmx.dev/api/registry/badge/version/@acusti/css-value-input)](https://npmx.dev/package/@acusti/css-value-input)         | React component that renders a text input for CSS values, with units, arrow-key increments and validation  |
| **[@acusti/use-keyboard-events][]** | [![version](https://npmx.dev/api/registry/badge/version/@acusti/use-keyboard-events)](https://npmx.dev/package/@acusti/use-keyboard-events) | React hook that runs document-level key handlers by priority, skipping keys a focused text field uses      |

### Data

_Making sense of messy text and values_

| NPM Package Name            | Version                                                                                                                     | Description                                                                |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| **[@acusti/parsing][]**     | [![version](https://npmx.dev/api/registry/badge/version/@acusti/parsing)](https://npmx.dev/package/@acusti/parsing)         | Loosely parse a string as JSON with numerous affordances for syntax errors |
| **[@acusti/matchmaking][]** | [![version](https://npmx.dev/api/registry/badge/version/@acusti/matchmaking)](https://npmx.dev/package/@acusti/matchmaking) | Utilities for approximate string matching (i.e. fuzzy search)              |
| **[@acusti/uniquify][]**    | [![version](https://npmx.dev/api/registry/badge/version/@acusti/uniquify)](https://npmx.dev/package/@acusti/uniquify)       | A function that ensures a string is unique amongst items                   |
| **[@acusti/textual][]**     | [![version](https://npmx.dev/api/registry/badge/version/@acusti/textual)](https://npmx.dev/package/@acusti/textual)         | Utilities for transforming and formatting text                             |
| **[@acusti/css-values][]**  | [![version](https://npmx.dev/api/registry/badge/version/@acusti/css-values)](https://npmx.dev/package/@acusti/css-values)   | Utilities for parsing different types of CSS values                        |

### Toolchain

_How the app is built, styled and shipped_

| NPM Package Name                           | Version                                                                                                                                                   | Description                                                                                                 |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| **[@acusti/vite-plugin-react-compiler][]** | [![version](https://npmx.dev/api/registry/badge/version/@acusti/vite-plugin-react-compiler)](https://npmx.dev/package/@acusti/vite-plugin-react-compiler) | Vite plugin that runs React Compiler natively via oxc-transform-react (no Babel)                            |
| **[@acusti/vite-plugin-svg-react][]**      | [![version](https://npmx.dev/api/registry/badge/version/@acusti/vite-plugin-svg-react)](https://npmx.dev/package/@acusti/vite-plugin-svg-react)           | Vite ≥ 8 rolldown-native plugin that imports SVGs as typed React components                                 |
| **[@acusti/sheets][]**                     | [![version](https://npmx.dev/api/registry/badge/version/@acusti/sheets)](https://npmx.dev/package/@acusti/sheets)                                         | React stylesheets from CSS imports (`?sheet`), server-rendered and optionally left out of the client bundle |

### Maintenance mode

These packages are stable and still published, but are no longer under
active development. They get fixes for bugs and compatibility issues, but
not new features.

| NPM Package Name                         | Version                                                                                                                                               | Description                                                                                              |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| **[@acusti/post][]**                     | [![version](https://npmx.dev/api/registry/badge/version/@acusti/post)](https://npmx.dev/package/@acusti/post)                                         | A promise-based node.js function for making graphql requests                                             |
| **[@acusti/appsync-fetch][]**            | [![version](https://npmx.dev/api/registry/badge/version/@acusti/appsync-fetch)](https://npmx.dev/package/@acusti/appsync-fetch)                       | A promise-based node.js function for making AWS AppSync API graphql requests                             |
| **[@acusti/aws-signature-v4][]**         | [![version](https://npmx.dev/api/registry/badge/version/@acusti/aws-signature-v4)](https://npmx.dev/package/@acusti/aws-signature-v4)                 | An isomorphic module implementing the [AWS Signature V4 (SigV4) signing process][aws sigv4] for requests |
| **[@acusti/use-is-out-of-bounds][]**     | [![version](https://npmx.dev/api/registry/badge/version/@acusti/use-is-out-of-bounds)](https://npmx.dev/package/@acusti/use-is-out-of-bounds)         | React hook to check if an element is outside its nearest clipping ancestor (or the viewport)             |
| **[@acusti/use-bounding-client-rect][]** | [![version](https://npmx.dev/api/registry/badge/version/@acusti/use-bounding-client-rect)](https://npmx.dev/package/@acusti/use-bounding-client-rect) | React hook for an element’s top, right, bottom and left, updated when it resizes                         |

[@acusti/appsync-fetch]:
    https://github.com/acusti/uikit/tree/main/packages/appsync-fetch
[@acusti/aws-signature-v4]:
    https://github.com/acusti/uikit/tree/main/packages/aws-signature-v4
[aws sigv4]:
    https://docs.aws.amazon.com/general/latest/gr/signature-version-4.html
[@acusti/css-values]:
    https://github.com/acusti/uikit/tree/main/packages/css-values
[@acusti/css-value-input]:
    https://github.com/acusti/uikit/tree/main/packages/css-value-input
[@acusti/date-picker]:
    https://github.com/acusti/uikit/tree/main/packages/date-picker
[@acusti/dropdown]:
    https://github.com/acusti/uikit/tree/main/packages/dropdown
[@acusti/input-text]:
    https://github.com/acusti/uikit/tree/main/packages/input-text
[@acusti/matchmaking]:
    https://github.com/acusti/uikit/tree/main/packages/matchmaking
[@acusti/parsing]:
    https://github.com/acusti/uikit/tree/main/packages/parsing
[@acusti/post]: https://github.com/acusti/uikit/tree/main/packages/post
[@acusti/sheets]: https://github.com/acusti/uikit/tree/main/packages/sheets
[@acusti/textual]:
    https://github.com/acusti/uikit/tree/main/packages/textual
[@acusti/uniquify]:
    https://github.com/acusti/uikit/tree/main/packages/uniquify
[@acusti/use-bounding-client-rect]:
    https://github.com/acusti/uikit/tree/main/packages/use-bounding-client-rect
[@acusti/use-is-out-of-bounds]:
    https://github.com/acusti/uikit/tree/main/packages/use-is-out-of-bounds
[@acusti/use-keyboard-events]:
    https://github.com/acusti/uikit/tree/main/packages/use-keyboard-events
[@acusti/vite-plugin-react-compiler]:
    https://github.com/acusti/uikit/tree/main/packages/vite-plugin-react-compiler
[@acusti/vite-plugin-svg-react]:
    https://github.com/acusti/uikit/tree/main/packages/vite-plugin-svg-react
[storybook instance]: https://uikit.acusti.ca/storybook/

## Developing

Use the Bun version that `packageManager` in `package.json` pins, or a
later one. Older versions rewrite `bun.lock`.

```bash
bun install
bun run build    # builds every package but docs and site, in dependency order
bun run buildall # builds every workspace, docs and site included
bun run dev      # starts Storybook (packages/docs) on port 6006
```

An import by package name (`@acusti/<pkg>`) gets that package’s built
`dist`, not its source. The site and the tests of dependent packages import
this way, as do some of the stories (see the
[docs README](packages/docs/README.md)). Rebuild after changing a package,
with `bun run build` or, for one package,
`bun run --filter '@acusti/<pkg>' build`.

The site (`packages/site`) has its own commands; see its
[README](packages/site/README.md).

## Tests and checks

```bash
bun run check # tsc, lint, format check and one vitest run, all to completion
bun run test  # vitest in watch mode
```

`bun run check` lists every check that failed. Run it after
`bun run build`.

## Package READMEs

Every package README follows the same outline, so readers know where to
look:

1. A short intro: what the package is for and when to use it. A package in
   maintenance mode says so first.
2. `## Installation`
3. `## Quick Start`, ending with a `### Key Props`, `### Key Options` or
   `### Key Exports` list, where an optional item’s name ends in `?`
4. `## Usage`, with an H3 per topic
5. `## API Reference`
6. `## Caveats` and `## Upgrading`, when needed

The site builds each listed package’s page from its README’s Quick Start
and Key list, and the build fails if they don’t match the format that
`packages/site/scripts/readme-usage.mjs` reads. The
[site README](packages/site/README.md#package-pages-read-each-readme) has
the rules.

## Building and Publishing

We use [changesets][] to maintain a changelog and manage versioning and
publishing.

To create a new changeset, run:

```bash
bun changeset
```

For the contents of the changesets, the format to document updated
dependencies (for the packages that depend on the packages receiving direct
updates) is:

```
- Updated dependencies
    - @acusti/aws-signature-v4@1.1.0
    - @acusti/post@1.1.0
```

When you are ready to do a release:

```bash
bun ver # builds, runs the checks, then versions and commits each package
bun pub # publishes to npm, then pushes the commits and version tags
```

`bun ver` needs a clean working tree and a branch that isn’t behind its
upstream. It starts with `bun run build` and `bun run check`, and versions
nothing if either fails. Then every package with a pending changeset, and
every package that has to follow a dependency’s bump, gets its own
`Release @acusti/pkg-name 1.2.3` commit, dependencies first. The commit’s
body lists the first sentence of each changeset, so start a changeset with
a title. To change your mind before publishing, reset the branch to the
commit before the releases.

`bun pub` also stops if the branch is behind its upstream, before it
publishes anything, since its push would be rejected afterwards. Rebase and
run `bun run build` before trying again. It runs `npm login` first if there
is no active npm session (one lasts about two hours). It tags each
package’s own release commit as `@acusti/pkg-name@1.2.3`, even if other
commits have landed since. If a package fails to publish, nothing is
pushed: fix the cause and run `bun pub` again to publish the rest. When npm
asks for 2FA and there are several packages to publish, check its “skip 2FA
for 5 minutes” option.

`bun run version` and `bun run publish` do the same as `bun ver` and
`bun pub`. (`bun publish` is Bun’s own command, which doesn’t run ours.)

### Prereleases (for alpha, can substitute for beta or rc)

To ship a prerelease instead of a stable version, enter changesets’
prerelease (`pre`) mode first — from `main`, once every changeset file
(`.changeset/*.md`) you want in the release has merged there. `bun ver`
(below) consumes all pending changeset files at once, so anything still on
an unmerged branch won’t be included.

```bash
bun changeset pre enter alpha  # writes .changeset/pre.json — commit it
bun ver                        # applies pending changesets, e.g. → 1.0.0-alpha.0
bun pub                        # in pre mode, auto-publishes to the alpha dist-tag
```

Iterate by adding changesets and repeating those last two commands (→
`1.0.0-alpha.1`, `…alpha.2`). To graduate to a stable release, exit
prerelease mode, then version and publish as usual:

```bash
bun changeset pre exit          # updates .changeset/pre.json — commit it
bun ver                         # drops the suffix, e.g. → 1.0.0
bun pub
```

Three things worth knowing:

- **Don’t pass `--tag` in pre mode** — `bun changeset publish` rejects it
  and publishes to the pre tag (`alpha`) automatically: each package that
  already has a stable release goes to the `alpha` dist-tag and `latest`
  stays put. (A package with no prior stable release is published to
  `latest` instead, so `npm install` still resolves — only relevant when
  prereleasing a brand-new package.)
- **Prerelease mode is repo-wide.** `.changeset/pre.json` puts the whole
  monorepo into prerelease mode; while it’s active, every package with a
  pending changeset versions as a prerelease. Finish a package’s
  alpha→stable cycle and `bun changeset pre exit` before releasing
  unrelated packages normally.
- **A `major` changeset takes `0.x` straight to `1.0.0`.** Changesets
  applies the literal semver bump regardless of being pre-1.0 — there’s no
  “0.x major = minor” downgrade.

[changesets]: https://github.com/changesets/changesets
