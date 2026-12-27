# @acusti/sheets

[![Open on npmx.dev](https://npmx.dev/api/registry/badge/version/@acusti/sheets)](https://npmx.dev/package/@acusti/sheets)
[![minzip size](https://bundlebadge.acusti.ca/minzip/@acusti/sheets)](https://bundlebadge.acusti.ca/package/@acusti/sheets)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/dependencies/@acusti/sheets)](https://npmx.dev/package/@acusti/sheets)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/downloads-month/@acusti/sheets)](https://npmx.dev/package/@acusti/sheets)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/updated/@acusti/sheets)](https://npmx.dev/package/@acusti/sheets)

`@acusti/sheets` lets a React component import its own stylesheet
(`import cardSheet from './card.css?sheet'`) and render it with
`<Style sheet={cardSheet} />`, as a `<style>` element that React hoists
into the `<head>`. It is made for server-rendered React 19 apps built with
[Vite][]: with the plugin’s `stripClientCSS` option, the CSS text reaches
the browser in the server-rendered HTML, and the client JavaScript leaves
it out instead of carrying it a second time.

Use it when you want each component’s CSS next to the component and loaded
only where it renders, without the CSS shipping twice on a server-rendered
page. A component library can use it too (see
[Building a component library](#building-a-component-library)). It was
extracted from [Outlyne][], where it runs in production.

[vite]: https://vite.dev
[outlyne]: https://outlyne.com

## Installation

```bash
npm install @acusti/sheets
```

It needs `react` and `react-dom` `^19.2` and `vite` `>=6.0.0` as peer
dependencies.

## Quick Start

Add the plugin to your Vite config. Turn on `stripClientCSS` for an app
whose pages are server-rendered:

```ts
// vite.config.ts
import styleSheets from '@acusti/sheets/vite';
import { defineConfig } from 'vite';

export default defineConfig({
    plugins: [styleSheets({ stripClientCSS: true })],
});
```

Then import a stylesheet with `?sheet` and render it beside your component
with `<Style>`:

```tsx
import { Style } from '@acusti/sheets';

import cardSheet from './card.css?sheet';

export default function Card() {
    return (
        <>
            <Style sheet={cardSheet} />
            <div className="card">…</div>
        </>
    );
}
```

For TypeScript, add the `?sheet` module type to `tsconfig.json`, next to
Vite’s: `"types": ["vite/client", "@acusti/sheets/client"]`. A `types` list
replaces the default of every installed `@types` package, so list each one
you need.

### Key Options

- **`stripClientCSS?`** (`boolean`, default `false`): Leaves CSS text out
  of the client build; the server build and the dev server always keep it.
- **`prefix?`** (`string`, default `''`): Put before every sheet’s href. A
  component library should set its own, such as `'@scope/ui/'`.
- **`library?`** (`'default' | 'raw'`): Builds a component library in one
  of the two forms it publishes, on Vite 8 or later. See
  [Building a component library](#building-a-component-library).
- **`root?`** (`string`, default Vite’s root): The directory each sheet’s
  href is relative to. See [styleSheets](#stylesheets) for all four.

## Usage

### How a ?sheet import works

`import cardSheet from './card.css?sheet'` gives a [`StyleSheet`](#types):

- **`{ href, css }`** in the server build, in dev, and in a client build
  without `stripClientCSS`. `css` is Vite’s own `?inline` output for the
  file, processed like any inlined CSS. A build minifies it when
  `build.cssMinify` is on (by default it follows `build.minify` in a client
  build and is on in a server build); in dev it isn’t minified.
- **`{ href, url }`** in a client build with `stripClientCSS`. `url` is
  Vite’s `?url` asset of the same processed CSS.

The href is `prefix` followed by the file’s path from `root`, URI-encoded
(`src/my card.css` gives `src/my%20card.css`). So it is the same in every
build and unique to the file within a build.

`<Style sheet={cardSheet} />` then finds the text in one of three places:

1. **The sheet**, when it carries `css`.
2. **The document**, when a server render already put the sheet there.
   React adopts that `<style>` (see
   [How React handles the style elements](#how-react-handles-the-style-elements)),
   so `<Style>` renders it without any text.
3. **The sheet’s `.css` asset**, fetched when it isn’t in either of those
   places, e.g. for a component that first appears on a client navigation.
   The render suspends until the text arrives, then the text goes in as a
   `<style>`, in render order.

Each URL is fetched once. A fetch that fails leaves the content unstyled
(rather than throwing to an error boundary), calls the
[`onError`](#styleprovider) handler, and isn’t retried, so a sheet that a
deploy removed isn’t requested on every render.

In dev, each `?sheet` module gets Hot Module Replacement: it accepts
updates to its CSS file and swaps the new text into the `<style>` that
holds it, in same-origin iframes too. Without it, an edit would only show
after a reload.

### How React handles the style elements

`<Style>` and `<RuntimeStyle>` render a `<style href precedence>`, which
React 19 treats as a resource:

- React puts it in the `<head>` of the document it renders into, once per
  href, in the order it first meets it among the sheets with the same
  precedence.
- React never updates the text of an href it has already inserted, and
  never removes a `<style>` it has inserted, even when the component that
  rendered it unmounts. For CSS that changes while the page is open, see
  [CSS that changes on the page](#css-that-changes-on-the-page).
- A server render merges the sheets of each precedence into one `<style>`
  and lists their hrefs in its `data-href`, separated by spaces. That’s why
  hrefs are URI-encoded: React can’t hydrate a hoisted `<style>` whose href
  has a space.
- On hydration, React adopts a server-rendered `<style>` whose `data-href`
  lists the href, without reading its text.

### CSS that changes on the page

For CSS that changes while the page is open, such as a theme switcher or a
live editor, render a plain `<style>` with no `href` or `precedence`. React
then updates its text in place and removes it on unmount:

```tsx
export function LiveTheme({ accent }: { accent: string }) {
    return <style>{`:root { --accent: ${accent}; }`}</style>;
}
```

React doesn’t hoist or dedupe a plain `<style>`: it stays where you render
it, once per instance, so render it in one place. In the `<body>`, it comes
after every sheet in the `<head>`, so it wins over all of them at equal
specificity, whatever their `precedence`.

`RuntimeStyle` doesn’t suit this. Each new href adds a `<style>` and leaves
the earlier ones in the `<head>`, still applying. Going back to an earlier
href adds nothing, so with equally specific rules, the last theme inserted
keeps winning over the one you went back to.

When the same CSS changes in one place and not in another, choose per
place. Outlyne hoists a site’s theme on its published pages, where it can’t
change, and renders it as a plain `<style>` in its editor. Check that the
CSS doesn’t rely on its place among the other sheets, since that differs
between the two.

### What it saves

Inlined CSS ships twice on a server-rendered page: once in the HTML and
again as strings in the JavaScript that hydrates it. Building Outlyne’s
published pages with and without `stripClientCSS` (in December 2026) shows
what stripping that text saves, in KB gzip:

| JavaScript           | Without | With  | Saved      |
| -------------------- | ------- | ----- | ---------- |
| Loaded by every page | 471.7   | 413.1 | 58.6 (12%) |
| All 21 lazy layouts  | 138.4   | 87.1  | 51.3 (37%) |

Before compression, that is 23% of the JavaScript every page loads and 65%
of the lazy layouts. When Outlyne first turned it on, every element’s
computed style and full-page screenshots were unchanged.

The runtime adds about 0.6 KB gzip to a client bundle for `<Style>` alone,
and about 0.7 KB with `StyleProvider` and `RuntimeStyle` too (minified with
Bun, React excluded).

### Rendering into an iframe

Content that a portal puts in an iframe needs a
[`StyleProvider`](#styleprovider) with the iframe’s `document`, so that its
sheets go into the iframe’s `<head>`. A sheet the page has but the iframe
lacks is then fetched for the iframe.

```tsx
import { StyleProvider } from '@acusti/sheets';
import { type ReactNode, useState } from 'react';
import { createPortal } from 'react-dom';

export function Frame({ children }: { children: ReactNode }) {
    const [body, setBody] = useState<HTMLElement | null>(null);
    return (
        <>
            {body == null
                ? null
                : createPortal(
                      <StyleProvider document={body.ownerDocument}>
                          {children}
                      </StyleProvider>,
                      body,
                  )}
            <iframe
                onLoad={(event) =>
                    setBody(
                        event.currentTarget.contentDocument?.body ?? null,
                    )
                }
                srcDoc="<!doctype html><html><head></head><body></body></html>"
                title="preview"
            />
        </>
    );
}
```

A provider covers its whole React subtree, portals included, so content in
the iframe that portals back out to the page (e.g. a popover in the page’s
`<body>`) needs a provider of its own with the page’s `document`.

### Building a component library

A component library can import its sheets with `?sheet` and render them
with `<Style>`, as an app does, and publish two builds of itself:

- **A default build** that works in any React 19 app, with or without Vite,
  the plugin or a server render. Each sheet ships as a minified string next
  to its component and renders as a plain hoisted `<style>`, as with Vite’s
  `?inline` import suffix, and the build imports nothing from
  `@acusti/sheets`, so a bundler that drops an unused component drops its
  CSS too.
- **A raw build** that the client of a Vite app with the plugin loads
  instead. Its sheets go through the app’s plugin like the app’s own, so
  with `stripClientCSS` they leave the client bundle too.

In the library’s own Vite dev server (e.g. a Storybook built with Vite), an
edit to a sheet hot-reloads, where React would keep the old text until a
reload.

Build both on Vite 8 or later, with the plugin’s `library` option and a
`prefix` of its own, with `vite build` and `vite build --mode raw`, in
either order:

```ts
// vite.config.ts
import styleSheets from '@acusti/sheets/vite';
import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => ({
    build: {
        lib: { entry: 'src/index.ts', fileName: 'index', formats: ['es'] },
        // a directory each, since a build empties its own first
        outDir: mode === 'raw' ? 'dist/raw' : 'dist/default',
        rolldownOptions: { external: [/^react(-dom)?(\/|$)/] },
    },
    plugins: [
        styleSheets({
            library: mode === 'raw' ? 'raw' : 'default',
            prefix: '@scope/ui/',
        }),
    ],
}));
```

Leave `@acusti/sheets` off the `external` list: the plugin replaces it in
the default build and keeps it external in the raw one. The raw build emits
each sheet’s processed CSS in its output at the sheet’s path from the Vite
root and imports it from there (e.g. `./src/card.css?sheet=<href>` from a
chunk at the root), so every sheet must sit inside that root. The plugin
fails a library build that keeps `@acusti/sheets` external in its default
build or imports a sheet from outside the Vite root. The raw build’s chunks
can sit anywhere in its output, as with `preserveModules`: it sets
Rolldown’s `makeAbsoluteExternalsRelative` to `true`, which its sheet
imports rely on. (On Vite 8.3, once a raw build in watch mode fails a
rebuild, it fails every later one until you restart it. Vite 8.4 fixes
that.)

Publish the raw build under the `acusti-sheets` export condition, and add
`@acusti/sheets` as an optional peer dependency (and as a dev dependency,
for the plugin):

```json
{
    "exports": {
        ".": {
            "acusti-sheets": "./dist/raw/index.js",
            "default": "./dist/default/index.js"
        }
    },
    "devDependencies": { "@acusti/sheets": "^3.1.0" },
    "peerDependencies": { "@acusti/sheets": "^3.1.0" },
    "peerDependenciesMeta": { "@acusti/sheets": { "optional": true } }
}
```

The plugin turns the condition on for an app’s client only. Its server
keeps the default build, which Node loads for a dependency Vite leaves
external, and both builds name each sheet the same, so the client adopts
the `<style>` the server rendered. An app without the plugin only ever sees
the default build, and needn’t install `@acusti/sheets`.

## API Reference

### Style

```ts
import type { StyleSheet } from '@acusti/sheets';
import type { JSX } from 'react';

declare function Style(props: {
    precedence?: string;
    sheet: StyleSheet;
}): JSX.Element | null;
```

Renders `sheet` as a hoisted `<style>` (see
[How a ?sheet import works](#how-a-sheet-import-works)). In a client build
with `stripClientCSS`, it suspends while it fetches a sheet that the page
doesn’t have yet (see [Caveats](#caveats)), and it renders nothing if that
fetch fails.

- `sheet`: a `?sheet` import.
- `precedence`: the precedence that React groups and orders the sheet by.
  Default `'medium'`.

### StyleProvider

```ts
import type { StyleErrorHandler } from '@acusti/sheets';
import type { JSX, ReactNode } from 'react';

declare function StyleProvider(props: {
    children?: ReactNode;
    document?: Document;
    onError?: StyleErrorHandler;
}): JSX.Element;
```

Tells each `<Style>` below it which document it renders into and what to do
when a stripped sheet fails to load. Each prop it leaves out comes from its
parent provider.

- `document`: the document the subtree renders into, for content that a
  portal puts in an iframe (see
  [Rendering into an iframe](#rendering-into-an-iframe)). Default: the
  page’s own.
- `onError`: called when a sheet’s `.css` fails to load. Since each URL is
  fetched once, it is called once per URL, and only the handler of the
  `<Style>` that first requested that URL is called. Default:
  [`reportError`](https://developer.mozilla.org/docs/Web/API/Window/reportError),
  which reports it as an uncaught error to the console and to any `error`
  event listener, such as an error monitor’s.

### RuntimeStyle

```ts
import type { JSX } from 'react';

declare function RuntimeStyle(props: {
    children: string;
    href: string;
    precedence?: string;
}): JSX.Element;
```

For CSS that you can only build while the app runs and that stays the same
while the page is open, e.g. a site’s saved theme. For CSS that changes,
use a plain `<style>` (see
[CSS that changes on the page](#css-that-changes-on-the-page)). Anything
you can write in a `.css` file belongs in a `<Style>` instead:
`RuntimeStyle` renders its CSS as given, unminified, and the text ships in
client JavaScript whatever `stripClientCSS` is set to.

- `children`: the CSS text.
- `href`: names the sheet, URI-encoded. Give different CSS a different
  href: React keeps the first text it inserts under each one (see
  [How React handles the style elements](#how-react-handles-the-style-elements)).
- `precedence`: as for `Style`. Default `'medium'`.

```tsx
import { RuntimeStyle } from '@acusti/sheets';

export function SiteTheme({ accent }: { accent: string }) {
    return (
        <RuntimeStyle href={`site-theme-${accent}`}>
            {`:root { --accent: ${accent}; }`}
        </RuntimeStyle>
    );
}
```

### styleSheets

```ts
import type { Plugin } from 'vite';

declare function styleSheets(options?: {
    library?: 'default' | 'raw';
    prefix?: string;
    root?: string;
    stripClientCSS?: boolean;
}): Plugin;
```

The default export of `@acusti/sheets/vite`: the Vite plugin that turns a
`?sheet` import into a [`StyleSheet`](#types).

- `stripClientCSS`: leave the CSS text out of the client bundle, giving
  each sheet a `url` in its place. It applies only to `vite build` in an
  environment whose consumer is the client; the server build and the dev
  server always keep the text. Only worth turning on when pages are
  server-rendered, and a library build ignores it. Default `false`.
- `prefix`: put before every href. Separately built bundles that render
  into one document each need their own (see [Caveats](#caveats)). Default
  `''`.
- `root`: the directory each href is relative to, resolved against Vite’s
  root. Default: Vite’s root, so a sheet’s href is e.g. `src/card.css`.
- `library`: build a component library in one of the two forms it
  publishes: `'default'`, which works in any React 19 app and imports
  nothing from `@acusti/sheets`, or `'raw'`, which keeps each `?sheet`
  import for an app’s plugin (see
  [Building a component library](#building-a-component-library)). Needs
  Vite 8 or later. Default: an app build.

The server and client builds must use the same `prefix` and `root` (see
[Caveats](#caveats)).

### Types

`@acusti/sheets` exports these types:

```ts
type StyleSheet =
    | {
          readonly css: string;
          readonly href: string;
          readonly url?: undefined;
      }
    | {
          readonly css?: undefined;
          readonly href: string;
          readonly url: string;
      };

type StyleErrorHandler = (
    error: unknown,
    sheet: { readonly href: string; readonly url: string },
) => void;
```

It also exports `StyleProps`, `StyleProviderProps` and `RuntimeStyleProps`,
the props of each component above. `@acusti/sheets/vite` exports `Options`,
the plugin’s options, and `@acusti/sheets/client` declares the
`*.css?sheet` module.

## Caveats

- **The server must render with the same plugin.** A stripped client finds
  a sheet’s text in the server-rendered HTML by its href, so every page it
  hydrates must come from a build that uses this plugin with the same
  `prefix` and `root`. Any sheet missing from the server-rendered HTML is
  fetched on its own, which is also what happens in a client-only app.
- **A fetch suspends.** Render a component whose sheet may be fetched in a
  transition (e.g. from a router navigation) or below a `<Suspense>`
  boundary, as you would a lazy component.
- **A fetched sheet waits on its chunk.** Its request starts only once the
  component that renders it does, after the component’s chunk has loaded,
  so a client navigation to that component takes one round trip more than
  loading the chunk alone.
- **It relies on how React handles resources.** Two of the behaviors in
  [How React handles the style elements](#how-react-handles-the-style-elements),
  adopting a server-rendered `<style>` by its `data-href` and putting a
  fetched sheet’s `<style>` in the `<head>` in render order, aren’t
  documented React APIs. If either changed, this package wouldn’t work
  properly, so its tests check both, and CI runs them against React canary
  to catch a change before a release ships it.
- **Hrefs must be unique across a document, not just a build.** `<Style>`
  takes any `<style>` that lists its href as the sheet already being there.
  So when separately built bundles render into one document (an app and a
  component library built with this plugin, two such libraries, or a host
  page and an embedded widget), two files at the same relative path
  collide, and only the first one’s CSS reaches the page (see
  [How React handles the style elements](#how-react-handles-the-style-elements)).
  Give each library its own `prefix`.

## Upgrading

v2 was published as `@acusti/styling`. Uninstall it, install
`@acusti/sheets`, and update your imports.

v3 is a clean break from v2:

- `<Style>` takes a `sheet` from a `?sheet` import instead of a CSS string
  as `children`. Move static CSS strings into `.css` files.
- For CSS built at runtime, use `<RuntimeStyle>`, and give different CSS a
  different href. v2 derived an href from the CSS, but React keeps the
  first text it inserts under an href, so a fixed one freezes the first
  CSS. If the CSS changes while the page is open, use a plain `<style>`
  instead (see
  [CSS that changes on the page](#css-that-changes-on-the-page)).
- `minifyStyles` is gone, since Vite minifies `?sheet` imports and
  `RuntimeStyle` renders its CSS as given.
- `SYSTEM_UI_FONT` is gone. If you used it, inline its value:
  `system-ui, Segoe UI, Roboto, Oxygen-Sans, Ubuntu, Cantarell, Helvetica Neue, Helvetica, Arial, sans-serif`.
