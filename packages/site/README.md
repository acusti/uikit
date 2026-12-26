# @acusti/uikit-site

The site at [uikit.acusti.ca](https://uikit.acusti.ca): what each uikit
package is for and how they fit together. It is private and never
published. The brief it implements is
[`plans/showcase-site.md`](../../plans/showcase-site.md).

It runs the latest workspace code of every package it shows, built with the
kit’s own toolchain: `@acusti/vite-plugin-react-compiler`,
`@acusti/vite-plugin-svg-react` and `@acusti/sheets` with `stripClientCSS`.

## Commands

Build the workspace packages first (`bun run build` at the repo root),
since the site imports their builds.

```bash
bun run --filter '@acusti/uikit-site' dev      # dev server with server rendering, port 5173
bun run --filter '@acusti/uikit-site' build    # prerender every route to dist/client
bun run --filter '@acusti/uikit-site' preview  # serve dist/client as Netlify does, port 4173
bun run --filter '@acusti/uikit-site' test     # vitest
bun run --filter '@acusti/uikit-site' tsc      # type-check the site and e2e/
bun run --filter '@acusti/uikit-site' test:e2e # axe on every page of the build, and share links in a browser
```

Set `PORT` to use another port for `dev` or `preview`. `test:e2e` needs
Playwright’s Chromium, which CI installs with
`bunx playwright install --with-deps --only-shell chromium`.

`test:e2e` runs two files with Playwright. `e2e/share.e2e.ts` copies and
opens share links. `e2e/a11y.e2e.ts` runs axe-core on every prerendered
route and the 404, at 1280 and 390 px: as each page loads, with each popup
in `main` open, and with each live editor open, on each of its tabs. Both
test `dist/client` as last built, so run the site’s `build` first. A
finding axe reports fails unless the test accepts it, with its reason, as a
false positive or as pending a fix in review. A pending one has its own
test that fails once the finding stops reproducing, so its fix has to
delete it. CI runs both after building the site.

## Package pages read each README

The build reads the README of every package that `src/catalog.ts` lists
(`scripts/readme-usage.mjs`, run from `vite.config.js`), and a package
page’s Usage section shows its Quick Start and Key list. A README that
doesn’t fit fails the build and `catalog.test.ts`. It needs:

- A `## Quick Start` section that holds only paragraphs and code blocks
  fenced with backticks, with at least one code block. Lists, block quotes,
  headings, `~~~` fences and indented code don’t render there, and neither
  do raw HTML, autolinks, `_emphasis_` (use `*emphasis*`) or formatting
  nested inside `**…**` or `*…*`.
- A `### Key Props`, `### Key Options` or `### Key Exports` subsection at
  the end of Quick Start, made only of top-level `-` or `*` bullets in the
  form ``- **`name`** (meta): description``. By convention (the script
  doesn’t check it), the name of an optional prop or option ends in `?`, as
  in TypeScript (``- **`value?`**``). The `(meta)` part is optional, and a
  description can continue on indented lines. Nested lists and other
  content are errors.
- Anchor links in Quick Start that resolve to a heading in the README.

The page links to the README’s `#api-reference` heading, falling back to
`#api`, `#options`, `#plugin-options` or `#payload-options`, and to
`#readme`, the top of the README, when it has none of them.

## How it’s put together

- **`src/catalog.ts`** lists the groups and the packages in each. The home
  page, the rail and every package page are generated from it, and
  `catalog.test.ts` fails if a published workspace package is in neither a
  group nor `unlisted`.
- **Routing** is `src/router.ts`: three kinds of page matched by pathname.
  `vite build` builds the client and the server, then renders every route
  `getRoutePaths()` lists with React’s `prerender` to
  `dist/client/<path>/index.html` (and `404.html`). On the client, the
  Navigation API turns same-site link clicks into React transitions; a
  browser without it loads each prerendered page in full.
- **Code splitting**: each bespoke demo, and each package’s Playground, is
  a `lazyModule` (`src/lazyModule.tsx`) in a chunk of its own, so the entry
  every page loads holds the shell, React and the catalog. The prerender
  lists a page’s chunks as module preloads, and hydration waits for them
  with the prerendered HTML on screen (no Suspense boundary, so no
  fallback). A chunk that fails to load reloads the page on a client
  navigation, and shows a note on a page’s first load.
- **Performance budget**: `scripts/budget.mjs` sets gzipped limits for the
  entry, each page’s scripts, and what loads on demand (the two code
  editors, share links, the workers and their WASM), and `vite build` fails
  when one is over. Every script and WASM file the build emits has to be
  counted by some measure, so one no page preloads fails the build until it
  has a line in the `lazy` list: a `module` line for a chunk, a `files`
  pattern for a worker, WASM, or a chunk whose imports its page has already
  loaded.
- **Playgrounds** (`src/playground/`) render each Interface component on
  its package page with a props panel and generated code. An instance is a
  `NodeSpec` from `@acusti/uikit-stage`, so it can move to the Stage (a
  `/stage/` editor, off until `IS_STAGE_ENABLED` in `src/router.ts` is
  turned on). Each component has an entry (`entries/`), which its own
  page’s Playground imports, so a page loads only the components it shows;
  `entries.ts` registers them all, for the build and the tests. An entry
  has its controls schema (the props a visitor can change, each with a kind
  and, where it has them, a default and limits), the props panel’s field
  for each of those kinds but boolean (`fields/`, imported one by one, so a
  page loads no field it doesn’t show), the callbacks that can carry
  actions and the JSON payload each hands one. `sanitizeProps` drops every
  prop an entry doesn’t declare, and any value its component can’t take
  (`getShapeError`, such as the wrong JSON type, a date that doesn’t parse
  or an enum value outside its options), before a spec renders. What the
  visitor enters goes through only that. `validateProps` and `validateNode`
  also hold each value to its control’s format and limits
  (`getValueError`), and list reserved names, unknown types and children,
  for a share link’s loader to reject a spec with. The code view is printed
  by `jsx.ts` and leaves out props equal to their defaults.
- **Share links**: “Copy link” puts a Playground’s props in the URL’s
  fragment (`#playground=…`) and says so in a popup, a `Dropdown`
  (`src/live/CopyLink.tsx`). The link is a Stage document of one node
  packed by `@acusti/uikit-stage`’s `serialize`. `src/live/useShareLink.ts`
  makes, opens and clears them, `src/live/OpenNotice.tsx` says what came of
  opening one in a popover at the top of the window, and
  `src/playground/shareLink.ts`, which loads on demand, holds the checks:
  opening a link rejects all of it for any one value `validateNode` does,
  an action, or a log, and making one leaves out each such value and names
  it. A page hydrates with the example and applies its link after.
- **Interface scenarios** (`src/demos/interface/`) are a realistic demo for
  each Interface package, registered in `demos/index.ts` with the other
  bespoke demos and shown on its package page before its Playground. Each
  sits in `DemoFrame` with a stage beside a panel (`Scenario.tsx`), under
  `.kit-theme`, which themes the kit’s components inside it as in a
  Playground (`playground/kit-theme.css`). Most take their toggles from the
  Playground’s `PropsPanel` and their entry’s controls; the css-value-input
  scenario’s panel is its own row of CSSValueInputs.
- **Link previews**: `App.tsx` renders each page’s `og:` and `twitter:`
  meta tags from `src/og.ts`, which describes each page’s preview card and
  its alt text. The build draws those cards as 1200×630 PNGs in
  `dist/client/og/` with `scripts/og.mjs` (SVG rasterized by resvg), set in
  static instances of Jost from `scripts/og-fonts/`, with the home card’s
  title drawn from `src/wordmark.svg`. On a Netlify deploy preview the tags
  name the preview’s own URL.
- **The build’s own numbers** come from `scripts/site-build.mjs`. The
  client build writes `dist/client/site-stats.json` (public, at
  `/site-stats.json`): each stripped sheet’s size and whether its text is
  in the client’s JavaScript, the components and hooks the compiler
  memoized in what ships, and the SVGs imported with `?react`. The server
  build reads it as `virtual:site-stats` to prerender “How this site is
  built” and the styling demo, and the client fetches it.
  `virtual:svg-react-examples` holds the module vite-plugin-svg-react
  generates for the svg-react demo. The compiler demo’s examples are the
  files in `src/demos/compiler/examples/`, which `live/sources.ts` adds to
  the build’s precompiled sources: to add one, add the file and its title
  in `src/demos/compiler/examples.ts`, or its test fails.
- **Styles** are `?sheet` imports rendered with `<Style>`: in the
  prerendered HTML, and kept out of the client JavaScript.

## Design rules

- **Design tokens** are in `src/tokens.css`. `contrast.test.ts` checks each
  text and ground pairing the CSS declares against WCAG AA.
- **Rules** are black. Most are light (`--rule-thin` 1px, `--rule` 2px,
  `--rule-heavy` 3px). `--rule-accent` is a heavy bar (2.75rem), across the
  hero’s composition and beside a package page’s shape. It’s there to bring
  visual interest to another grid now and then, such as a demo layout. Use
  it sparingly, one bar per view at most, so it stays an accent and doesn’t
  become a pattern.
- **Shapes** always sit beside the text they stand for (the rail’s labels,
  the group headings). A shape shown without its group’s name, as in the
  “works with” lists, gets a black keyline (`<Shape hasKeyline>`), since
  cyan and yellow alone are faint on white. The hero’s composition is
  decorative and hidden from assistive tech, so its shapes go without. The
  wordmark is the only colour used as text; its SVG is hidden from
  assistive tech and the heading and link it sits in are named “uikit”.

## Typeface

[Jost](https://github.com/indestructible-type/Jost), by the Jost Project
Authors, under the SIL Open Font License 1.1 (`src/fonts/OFL-Jost.txt`).
The latin subsets of the variable upright and italic fonts come from
[Fontsource](https://fontsource.org/fonts/jost). It is named only in the
`@font-face` blocks and `--font-sans` in `src/tokens.css`, so it can be
swapped there alone.

Code is set in
[JetBrains Mono](https://github.com/JetBrains/JetBrainsMono), by the
JetBrains Mono Project Authors, also under the SIL Open Font License 1.1
(`src/fonts/OFL-JetBrainsMono.txt`): the latin subset of its regular
weight, from Fontsource. It is named only in its `@font-face` block and
`--font-mono`, and a page downloads it only if it shows code.

## Wordmark

`src/wordmark.svg` is the repo’s `wordmark.svg` with its “ui” path filled
with `currentColor`, imported through `?react`, so the same file is black
on white in the hero and white on black in the rail. The original at the
repo root stays as it is for the README, except that it repeats the cyan
token’s P3 value for its “kit”, picked by the README’s `<picture>` through
the `#p3` fragment, so a change to that value goes in both.
