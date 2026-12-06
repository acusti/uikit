# uikit.acusti.ca — Showcase Site Brief

## Why

uikit.acusti.ca points at Storybook. Storybook is a good workbench for the
maintainer, but it shows packages one at a time as a list of props. It
doesn’t answer the questions a visitor arrives with: what is this, which
parts would help me, and do they work well together? The new site answers
those questions by letting people use the packages, not just read about
them.

## Goals

1. **Explain the kit in under a minute.** A visitor should come away
   knowing what uikit is, how its packages group together and which group
   is relevant to them.
2. **Build an intuition through direct manipulation.** Every demo can be
   changed: props, content, styling. Change it first, read the docs second.
3. **Show the patterns that matter.** Each demo is a realistic scenario
   that shows off the package’s strongest qualities (anchor positioning at
   viewport edges, a streaming LLM response that parses at every token),
   not a list of every prop.
4. **Let people write their own.** Demos can be edited as code, and (after
   launch) components can be composed onto a shared page (“the Stage”).
5. **Time travel** (after launch, with the Stage). Every change to the
   Stage is an operation in an event log. Undo, redo, scrub and share it.
6. **Look like nothing else.** A bold, Bauhaus-derived visual identity
   instead of the generic SaaS and AI-generated look.
7. **Dogfood.** The site is built from the latest workspace versions of the
   packages, with the repo’s own toolchain. The way it’s built is part of
   the showcase.

## Non-goals (v1)

- Replacing Storybook. It stays as the maintainer’s workbench and reference
  (see “Hosting”).
- Full API reference pages. Link to each package’s README on npm or GitHub
  rather than duplicating it.
- Multi-user collaboration on the Stage. The event log design should not
  rule it out, but the Stage is single-user.
- Persisting work server-side. Sharing goes through the URL.

---

## Information architecture: how the packages group together

The README currently lists packages in two flat tables (active and
maintenance). The site, and then the README, should group them by **the
role they play in building a React app**. The dependency graph shows how
the groups connect: Interface components build on each other (dropdown →
use-keyboard-events, css-value-input → input-text) and on Data utilities
(dropdown → matchmaking, css-value-input → css-values).

Each group is tied to one Bauhaus shape and one process ink (see “Design”).

| Group         | Shape / colour    | Role                                                       | Packages                                                                |
| ------------- | ----------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------- |
| **Interface** | ■ magenta square  | Components people touch, and the keyboard layer under them | dropdown, date-picker, input-text, css-value-input, use-keyboard-events |
| **Data**      | ▲ yellow triangle | Making sense of messy text and values                      | parsing, matchmaking, uniquify, textual, css-values                     |
| **Toolchain** | ● cyan circle     | How the app is built, styled and shipped                   | vite-plugin-react-compiler, vite-plugin-svg-react, styling              |

Three groups, so each takes one of the three shapes and one of the three
process inks (cyan, magenta, yellow), with black, the fourth ink, kept for
rules and type. (An earlier draft had a fourth group, Behavior, for the
hooks; with use-is-out-of-bounds and use-bounding-client-rect retired, only
use-keyboard-events remained, and it belongs with the components it
powers.)

Every package on the site is actively developed. If one moves to
maintenance mode later, it stays in the group whose role it plays but is
visually de-emphasized wherever it appears: outline rather than filled
shape, and a “maintenance” label. `catalog.ts` records
`status: 'active' | 'maintenance'` per package, separately from its group,
so a package can change status without moving.

**Not on the site**: post, appsync-fetch and aws-signature-v4 are
server-side request utilities that don’t fit the React story, and the
maintainer no longer uses them. use-is-out-of-bounds and
use-bounding-client-rect are being replaced by CSS anchor positioning (the
dropdown demo shows that approach instead). All five are in maintenance
mode, and their GitHub READMEs remain their home. The repo README lists
them under maintenance mode.

**Cross-links are a first-class feature.** Each package page names what it
is built on and what builds on it, e.g. “dropdown’s search is matchmaking;
its keyboard handling is use-keyboard-events”. The site’s “how this site is
built” section shows the Toolchain group in action.

### Repo hygiene to do alongside (small, independent)

- `package.json` description mentions “a drag-and-drop library”, which
  doesn’t exist in the repo.
- README defines a link for `@acusti/webcrypto`, which doesn’t exist.
- README’s description of `@acusti/styling` (“renders a CSS string to the
  `<head>`”) predates v3 (`?sheet` imports, CSS left out of the client
  bundle).
- Regroup the README tables by the groups above, using the same order and
  wording as the site.

Directories under `packages/` should **not** move: renaming them breaks
links, `git blame` and changeset history for no user-visible gain. The
grouping is presentational, recorded in one shared data file (see
`catalog.ts` below) that both the site and a README check can read.

---

## Site structure

One long home page plus one page per package. All pages share the same
chrome: a fixed left rail with the three shapes as navigation, and (after
launch, with W5) the Stage drawer.

1. **Home**
    - Hero: a live Bauhaus composition made of kit components. Its geometry
      is driven by css-value-input fields placed right on it, so the first
      interaction a visitor has is editing a real component.
    - “What is uikit” in two sentences, then the three groups as large
      shape-coded blocks.
    - One featured demo per group (see “Demo catalogue”). Toolchain’s is
      “How this site is built”, with real numbers: bytes of CSS kept out of
      the client bundle, components memoized by the compiler.
2. **Package page** (one per package, generated from `catalog.ts`)
    - Header: a group eyebrow (“■ INTERFACE”, linking to the group on the
      home page) above the package name, and on wide screens a decorative
      cell with the group shape, large and cropped, against the heavy
      accent bar.
    - One-line pitch, install command, link to README and npm.
    - 1–3 scenario demos. For components, each is a Playground (below).
      Packages that aren’t components (the Data utilities, the Vite
      plugins, styling) get bespoke demos instead, registered as demo
      components when they should still go through the Playground.
    - “Works with” cross-links.
    - **Dependencies**: every runtime dependency, kit packages first (as
      links), then outside ones, plus required peers on their own line. An
      empty list reads “None.”
3. **Stage** (follow-up after launch, W5): a full-screen canvas reachable
   from any page (drawer or `/stage`). Any demo can be sent to the Stage
   with a “Put on stage” button.

---

## Core systems

These three systems are most of the engineering. Each is specified enough
to be built in its own session.

### 1. Playground (props and code)

Every demo is a **Playground**: a rendered component instance, a props
panel and a code view.

- **Source of truth is a serializable instance spec**, not code:

    ```ts
    type NodeSpec = {
        id: string;
        type: string; // key into the component registry
        label?: string; // set by the Stage with uniquify on insert
        props: Record<string, JsonValue | ActionSpec>;
        children?: Array<NodeSpec | string>;
    };
    ```

- **Component registry.** Each showcased component registers its `type`,
  the component itself, and a **controls schema** that describes its
  editable props (kind:
  `boolean | enum | string | number | css-length | date | color | items`,
  plus default, min/max and options). Three rules keep W3’s registry ready
  for the Stage (W5), which builds on it after launch:
    - **Editable content goes through props** (`label`, `title`, items),
      not string children. No Stage op edits a text child, so content in
      children can’t change once it is on the Stage.
    - **Callback props declare their payloads.** The registry says which
      callbacks can carry actions and how their arguments become the JSON
      `$item` and `$value` an action reads (for Dropdown’s `onSubmitItem`,
      `{ label, value, path }`, not the DOM element or event).
    - **Only declared props render.** A spec’s props pass to the component
      only if the registry entry declares them (its controls schema plus
      its action callbacks); anything else is dropped when a spec renders
      and rejected when a link loads. See “Sharing” for why.
- **Props panel is built from the kit itself**: `Dropdown` for enums,
  `CSSValueInput` for lengths and numbers, `InputText` for strings,
  `DatePicker` for dates. The controls are themselves a demo.
- **Code view is generated** from the spec as idiomatic JSX, read-only by
  default and updated live as props change. This gives a lossless,
  always-in-sync view without having to parse JSX back into props.
- **“Edit code”** forks the instance into free-form code mode (see 2). The
  props panel is disabled for a forked instance; “Reset” returns to spec
  mode. Two-way JSX↔props sync is explicitly out of scope: it is fragile
  and it is not what makes the experience good.

### 2. Live code editing

- Editor: CodeMirror 6 (small, modular, accessible) with TSX highlighting.
- Transform: JSX/TS → JS in the browser with `sucrase` (about 37 KB
  brotli), per S1 (#601). Its `imports` transform turns imports into
  `require()` calls, and the site’s `require` looks each one up in a fixed
  map.
- Execution: evaluate the module with that injected scope (`React`, every
  `@acusti/*` package; the Stage API joins it with W5) inside an error
  boundary. Errors render inline in the demo, never take down the page.
- **React Compiler, live**: a “Compiled” tab shows what
  `@acusti/vite-plugin-react-compiler` emits for the code being edited,
  using the oxc React Compiler’s WASM binding in a worker, loaded only when
  the tab opens. Its output is byte-identical to the plugin’s. The default
  demos are compiled at build time, so the tab shows them without loading
  the binding. See #601 for sizes and loading.
- **Sharing**: code the visitor typed runs in their own page, which is
  fine. Share links carry only declarative documents (specs and Stage
  logs), never free-form code. That alone doesn’t stop a link from running
  script: JSON props can express `dangerouslySetInnerHTML` or an iframe’s
  `srcDoc`. So a spec renders only the props its registry entry declares
  (see “Component registry”), and loading a link rejects any other prop.
  Loading a link also checks each value against its control’s kind (a
  `color` parses as a colour, a `css-length` as a length, a `date` as a
  date), so a value can’t carry a `url(…)` into CSS or hand a component
  something it throws on. With that, opening someone’s link never runs code
  they wrote or loads from another server. If sharing edited code is added
  later, it runs in a sandboxed iframe.

### 3. The Stage: declarative operations and an event log

The Stage is a page whose structure is a document of `NodeSpec`s.
Components on it can change that structure through declarative operations,
and every operation is recorded.

**Operations** (the entire mutation vocabulary):

```ts
type PropValue = JsonValue | ActionSpec;

// what actions are written in
type OpTemplate =
    | {
          op: 'insert';
          node: NodeTemplate | { clone: NodeRef };
          parent: NodeRef;
          index?: number | 'after-self';
      }
    | { op: 'remove'; target: NodeRef }
    | {
          op: 'update';
          target: NodeRef;
          props: Record<string, PropValue>;
          unset?: string[];
      }
    | { op: 'move'; target: NodeRef; parent: NodeRef; index: number };

// what the log stores
type Op =
    | { op: 'insert'; node: NodeSpec; parent: string; index?: number }
    | { op: 'remove'; target: string }
    | {
          op: 'update';
          target: string;
          props: Record<string, PropValue>;
          unset?: string[];
      }
    | { op: 'move'; target: string; parent: string; index: number };

type ActionSpec = { $action: ActionBody };
type ActionBody =
    | OpTemplate[]
    | {
          match: string;
          cases: Record<string, OpTemplate[]>;
          default?: OpTemplate[];
      };
```

`NodeRef` is a node id or a relative reference (`$self`, `$parent`).
`NodeTemplate` is a `NodeSpec` whose ids are optional. The log stores only
the **concrete** `Op`: ids instead of references, a numeric index (an
insert without one appends to the parent’s children), complete nodes. Each
logged op is stored with its **inverse**, computed when it is applied, so
undo never needs to replay from the start. (`update`’s `unset` lists keys
to remove, so that the inverse of adding a prop can remove it.)

**Declarative actions.** A prop whose value is an `ActionSpec`,
`{ "$action": ActionBody }`, is turned into a callback that dispatches ops.
For example, a Dropdown whose items spawn or delete Dropdowns:

```json
{
    "type": "Dropdown",
    "props": {
        "onSubmitItem": {
            "$action": {
                "match": "$item.value",
                "cases": {
                    "spawn": [
                        {
                            "op": "insert",
                            "parent": "$parent",
                            "index": "after-self",
                            "node": { "clone": "$self" }
                        }
                    ],
                    "delete": [{ "op": "remove", "target": "$self" }]
                }
            }
        }
    }
}
```

The `$action` wrapper makes actions explicit: any object prop value with an
own `$action` key is an action, so `$action` is reserved as a key inside
prop values. Prop keys and node ids starting with `$` are reserved for the
Stage: applying an op or loading a shared link rejects a node or prop that
uses one.

An insert’s `node` is either a `NodeTemplate` or `{ "clone": NodeRef }`.
The interpreter resolves both into a complete `NodeSpec` **before** the op
is logged: a clone deep-copies the referenced node’s spec and gives it and
every descendant a fresh id. So the log only ever contains concrete nodes
with ids, and replaying it never depends on references being resolved the
same way twice. Ids are generated by the interpreter, never written by hand
in action specs.

The action language stays tiny: op lists, `$self` / `$parent` / `$item` /
`$value` substitution, and a `match` on one value. Anything more complex is
written as code with the imperative API:

```ts
const { self, dispatch } = useStage();
dispatch({ op: 'remove', target: self });
```

**Event log.**

- A list of `{ id, at, actor, op, inverse, group? }`, where `actor` is
  `user` (a direct edit) or `node:<id>` (a component’s action). Ops
  dispatched together (a `match` case with several ops) share a `group`.
- A **cursor** into the log. Current document = ops applied up to the
  cursor. Undo/redo move the cursor by one step, where a group is one step;
  the timeline shows groups as one entry, and its scrubber moves the cursor
  anywhere.
- Appending after rewinding **truncates** the redo tail (standard editor
  behaviour). History is strictly linear: one line, no branches.
- **Coalescing**: rapid edits to the same prop (dragging a value, typing)
  merge into one entry within a short window, so the timeline stays
  readable.
- **Timeline UI**: a horizontal strip of ops, each a small shape in its
  node’s group colour. Play/pause replays the log at a readable speed,
  which also makes a great hero animation.
- **Sharing**: the document at the start of the log, the ops without their
  inverses and the cursor serialize into the URL’s fragment (`#…`),
  compressed with deflate-raw and base64url. Opening the link replays the
  log to rebuild the inverses, which also validates it, and restores the
  cursor where the sharer left it. Leaving inverses out keeps links short
  (a remove’s inverse holds a whole subtree), and the fragment is never
  sent to the server, so long logs don’t hit request-line limits and shared
  documents stay out of server logs. `packages/stage/README.md` is the
  authority on these details.
- **Names**: inserted nodes are labelled with `uniquify` (“Dropdown”,
  “Dropdown 2”, …). Small dogfooding, but a real one.

**What time travel does not cover**: internal component state that isn’t in
the spec (a dropdown being open, text mid-edit, a focused field) is not
replayed. Node ids are used as React keys, so nodes the op didn’t touch
keep their state across undo/redo. That is the correct behaviour, but the
UI should make clear that the log records structure and props.

**Build the Stage core as a pure TypeScript module** (document model,
apply, inverse, log, cursor, serialization) with no React dependency and
thorough tests, before any UI. It lives in its own private workspace,
`packages/stage` (`@acusti/uikit-stage`), which the site depends on. That
keeps it testable through the repo’s normal Vitest projects and lets it be
built in parallel with the site scaffold without the two touching the same
files.

---

## Demo catalogue

One scenario per package, chosen to show what is distinctive about it.
Featured demos on the home page are marked ★.

**Interface**

- ★ **dropdown**: a trigger you can drag anywhere, including into viewport
  corners and inside a scrolling container. The panel reflows through
  anchor positioning. Toggles for `isSearchable`, `allowCreate`,
  `keepOpenOnSubmit`, `openOnHover`. Also the
  dropdown-that-spawns-dropdowns Stage starter.
- **date-picker**: a booking range picker (`isRange`, `isTwoUp`, month
  limits), with the selected range shown as a geometric bar.
- **css-value-input**: a property panel driving the hero composition. Show
  arrow-key and shift-arrow stepping, unit conversion and validators.
- **input-text**: inline-editable headings (`doubleClickToEdit`,
  `selectTextOnFocus`, `discardOnEscape`) and an auto-growing multiline
  field.
- **use-keyboard-events**: stacked layers (page, panel, modal) that each
  claim keys, showing `priority` and `ignoreUsedKeyboardEvents` deciding
  which layer handles a keypress, with a live key log. Links to the
  dropdown demo, whose keyboard handling it is.

**Data**

- ★ **parsing**: a simulated LLM response streaming in token by token, with
  a scrubber. Side by side: `JSON.parse` (failing at almost every point)
  and `@acusti/parsing` producing a usable, growing object. Plus an
  editable “break this JSON” box (missing quotes, trailing commas, raw line
  breaks, prose before and after) showing preamble, value and postscript.
- **matchmaking**: type a query against a list; each item shows its score
  and rank updating live, with `excludeMismatches` as a toggle. Then link
  to the dropdown demo, which uses it.
- **uniquify, textual, css-values**: small “try it” input/output widgets,
  one on each of their package pages, instead of a full scenario
  Playground.

**Toolchain**

- ★ **“How this site is built”**: the site’s own numbers, gathered at build
  time. CSS bytes `@acusti/styling` kept out of the client bundle; count of
  components and hooks memoized by the compiler; the SVG icons on the page
  imported through `?react`.
- **vite-plugin-react-compiler**: the live “Compiled” tab, opening on
  before/after examples compiled at build time.
- **vite-plugin-svg-react**: an SVG imported with `?react`, its props
  (size, colour, `aria-label` with `role="img"`) driven from a props panel,
  next to the component code the plugin generates. After launch, W9 turns
  it into an **SVG playground**:
    - **Input**: example SVGs, a paste box and a file upload.
    - **Three panes**: the original (rendered as an `<img>` from a blob
      URL, so its scripts never run), the optimized SVG and the component
      module, each with its byte size and the saving.
    - **The component, live**: compiled and rendered through W4’s runtime,
      with W3’s props panel and JSX view. A generated component takes the
      same props whatever the SVG, so one controls schema covers it.
    - **The same pipeline as the build**: the plugin’s own `optimize.ts`
      and `generate.ts`, bundled for the browser unchanged (see
      “Decisions”), with OXVG from `@oxvg/wasm`. A spike produced output
      byte-identical to the plugin on `@oxvg/napi`. OXVG starts in about
      110 ms and optimizes a small SVG in about 13 ms.
    - **Cost**: 22 KB of JS plus a 1.26 MB (brotli) `.wasm`, in its own
      chunk, loaded in a worker only when the demo opens. W8’s performance
      budget counts it separately from the page.
- **styling**: a component’s `?sheet` source, read-only, next to what the
  prerendered page holds (the `<style>` in the HTML) and the proof that the
  JS bundle has none of it. Edits go through `RuntimeStyle`: fetch the
  sheet’s `url`, pass the text as its children and change its `href` with
  each edit, to show the contrast: the `?sheet` adds no CSS to the JS
  bundle, while CSS built at runtime ships as a string. Links to “How this
  site is built”.

---

## Design

### Direction

Bauhaus geometry, printer’s inks: the shapes, grid and letterforms come
from the Bauhaus; the colour comes from CMYK process printing, which keeps
the page light.

- **Colour**: cyan `#35c3ed` (the “kit” in the uikit wordmark), process
  magenta `#ff0090` and yellow `#ffe600`, with near-black `#141414` ink on
  a white ground. On displays with a wider gamut
  (`@media (color-gamut: p3)`) the three inks switch to Display P3 versions
  written in OKLCH, each keeping its sRGB colour’s lightness and hue with
  more chroma: cyan `oklch(76.2% 0.180 222.8)`, magenta
  `oklch(65% 0.292 357.5)`, yellow `oklch(91.7% 0.217 101.4)`. Contrast
  with ink stays within about 0.1 of the sRGB values (9.0, 4.9 and 14.5:1),
  since OKLCH lightness tracks luminance closely; re-check it if the chroma
  changes, as magenta has the least headroom over 4.5:1. The site’s
  wordmark takes its “kit” from the cyan token so the two match. No
  gradients, no other hues. Each colour belongs to one group, so colour on
  the page carries information. Colour is a fill only: it appears in the
  shapes and a thin top edge on each group, and never as text. Large flat
  blocks of colour are kept for one thing: a selected or current state (the
  current rail item is filled with its group colour, its shape turning
  ink). Smaller states (a selected option, the active timeline entry) may
  set ink on any of the three fills too. The fill is never the only cue
  (see “Accessibility”). The wordmark is the one exception to “never as
  text”: it is a logo, and its accessible name is “uikit”.
- **Wordmark**: the repo’s `wordmark.svg` (Futura, adjusted; black “ui”,
  cyan “kit”) is the home page heading. On black, “ui” turns white.
- **Shape**: circle, square and triangle are the navigation, the group
  markers, the timeline glyphs and the loading states.
- **Grid**: a strict asymmetric grid with black rules (1–3px), never grey,
  and a heavy black bar used sparingly as an accent (as in the hero’s right
  column, between the square and the circle and triangle). Content aligns
  hard to the grid; whitespace is structural, not padding.
- **Type**: very large, tight, lowercase or all-caps display settings; text
  rotated 90° along rules where it helps the composition.
- **Motion**: few, mechanical movements (slide, rotate in 90° steps, snap).
  Everything respects `prefers-reduced-motion`.
- **The components are themed to match.** This shows the kit’s stylability
  (dropdown’s `.uktdropdown-*` layout classes, colour scheme variables).
  Each package page also offers a “default styles” toggle so people see
  what they get out of the box.

### Avoid

Purple or blue-to-pink gradients, glassmorphism, soft drop shadows, grids
of rounded cards with emoji or line icons, “✨”, centred hero with a
gradient headline and two pill buttons, generic copy (“supercharge your
workflow”). Copy should be specific, short and slightly dry.

### Accessibility

- Cyan and yellow on white fail contrast (about 2:1 and 1.3:1), and magenta
  (about 3.7:1) passes only for large text, so no text is set in any of the
  three. Ink on a fill passes: about 14.5:1 on yellow, 8.9:1 on cyan and
  5.0:1 on magenta (4.9:1 for its P3 version). (Process magenta was chosen
  over `#ec008c` partly for this: ink on `#ec008c` is 4.3:1, short of AA.)
  Verify every text/background pair against WCAG AA.
- Colour is never the only carrier of meaning: groups always pair colour
  with shape and name. Because a coloured shape is always next to the text
  it stands for (rail labels, group headings, Stage timeline entries with
  their op named in text or an accessible label), the shapes are
  supplementary graphics and their low contrast against white is
  acceptable. A shape that ever has to be understood on its own gets a
  black outline.
- A coloured fill or edge never marks a state on its own. Against white,
  yellow is about 1.3:1 and cyan about 2:1, below the 3:1 that WCAG 1.4.11
  requires for “visual information required to identify … states”, and
  colour alone fails 1.4.1. So every selected, current or active state also
  gets a cue in ink that meets 3:1 by itself (a black rule, outline,
  underline or marker, or a shape that turns from its colour to ink, as in
  the current rail item); the fill or edge reinforces it. Focus indicators
  are always ink, never a palette colour.
- Full keyboard use of the playground, props panel, code editor and Stage
  timeline (the kit’s own keyboard handling should make this a strength).

### Typography: Futura and its availability

Facts that shape the decision:

- **macOS and iOS** ship Futura, but only a few faces: Medium, Medium
  Italic, Bold, Condensed Medium and Condensed ExtraBold. There is no Book
  or Light weight, so there is no comfortable body weight.
- **Windows and Android** don’t ship Futura at all.
- Licensing commercial Futura (Futura PT, Futura Now) as a web font is
  possible but costs money and ties the site to a vendor.

**Decision: [Jost](https://github.com/indestructible-type/Jost)**, an
open-source (OFL) typeface modelled on Futura. It is a variable font
covering weights 100–900, with a matching italic, so one or two self-hosted
WOFF2 files cover display and body on every platform with the same metrics
everywhere.

Do **not** put system Futura first in the stack with Jost as the fallback:
the two have different metrics and weights, so layout and the look would
differ between Apple devices and everything else.

Jost is a trial: if it doesn’t hold up, the plan is to license Futura. Keep
that swap cheap. Declare the family in one stylesheet (one `@font-face` per
style: upright and italic) and one `--font-sans` token, never name the font
anywhere else, and don’t depend on Jost-only features (variable weights
between the standard steps, Jost-specific OpenType alternates).

Code: a monospace with geometric character so code blocks don’t clash. For
example JetBrains Mono, or the system monospace stack to save bytes.

---

## Technical architecture

- **New workspace**: `packages/site` (`@acusti/uikit-site`, private), next
  to `packages/docs`. Depends on the showcased packages through
  `workspace:^`, so the site always runs the latest code.
- **Stack**: Vite 8, React 19, `@acusti/vite-plugin-react-compiler`,
  `@acusti/vite-plugin-svg-react`, `@acusti/styling` (with
  `stripClientCSS`).
- **Rendering**: prerender every route to static HTML at build time (React
  19 `prerender` from `react-dom/static`), then hydrate. This is needed to
  dogfood `@acusti/styling` fully: its sheets arrive in the HTML and
  hydrate in place, on top of leaving their text out of the client bundle.
  It also gives fast first paint and real HTML for search engines and link
  previews.
- **Routing**: a small client router or React Router in framework/SSG mode.
  Decide in the scaffold session; prefer the smallest thing that
  prerenders.
- **`catalog.ts`**: the single source for groups, packages, pitches,
  cross-links and featured demos. The package pages and the home page are
  generated from it, and a test checks that every published workspace
  package appears in it exactly once, either in a group or in an explicit
  `unlisted` array (post, appsync-fetch, aws-signature-v4,
  use-is-out-of-bounds, use-bounding-client-rect), so a new package can’t
  be left off by accident. The test skips every workspace marked `private`
  (`uikit-site`, `uikit-stage`, and `uikit-docs` once W0 marks it), since
  those are workspaces, not packages for users. Until then it also excludes
  `uikit-docs` by name.
- **Hosting**: the site at the root of uikit.acusti.ca; Storybook moves to
  `uikit.acusti.ca/storybook/` (both built in the one Netlify build, with
  the Storybook build output copied into the site’s `dist`). Package
  READMEs that link to Storybook story URLs need updating, or redirects
  added for the old `/?path=…` URLs.
- `bun run build` keeps excluding docs and site; `buildall` includes both.

---

## Workstreams

Each workstream is sized for one implementation session. Arrows show
dependencies; everything else can run in parallel.

| #   | Workstream                    | Depends on                        | Output                                                                                                                                                                                                              |
| --- | ----------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| W0  | Repo hygiene and grouping     | —                                 | Fixed stale references; README regrouped by the groups above                                                                                                                                                        |
| W1  | Site scaffold + design tokens | —                                 | `packages/site` with Vite, compiler plugin, styling, prerendering; Jost; colour, grid and type tokens; shell with left rail; `catalog.ts` and its completeness test; Netlify config with Storybook at `/storybook/` |
| W2  | Stage core (`packages/stage`) | —                                 | Document model, ops, inverses, log, cursor, coalescing, URL serialization, action-spec interpreter; full unit tests                                                                                                 |
| W3  | Playground                    | W1                                | Component registry, controls schema, props panel built from kit components, JSX generation                                                                                                                          |
| S1  | Spike: in-browser transform   | —                                 | Done (#601): sucrase for the editor, the oxc React Compiler WASM binding for the Compiled tab                                                                                                                       |
| W4  | Live code editing             | W3, S1                            | CodeMirror editor, transform, scoped eval, error boundary; live Compiled tab per S1 (#601)                                                                                                                          |
| W5  | Stage UI                      | W1, W2, W3                        | Stage canvas, “Put on stage”, timeline scrubber, replay, share link, dropdown-spawns-dropdowns starter                                                                                                              |
| W6  | Demos, Interface              | W3                                | Scenarios from the catalogue                                                                                                                                                                                        |
| W7  | Demos, Data + Toolchain       | W3 (W4 for the live compiler tab) | Parsing stream demo, matchmaking, uniquify/textual/css-values widgets, compiler before/after examples, svg-react and styling demos, “How this site is built” section                                                |
| W8  | Polish and launch             | W3, W4, W6, W7                    | Accessibility audit, contrast check, reduced motion, OG images, Storybook redirects, performance budget                                                                                                             |
| W9  | SVG playground                | W3, W4                            | svg-react’s demo extended to pasted and uploaded SVGs: original, optimized and component panes; the plugin’s source bundled for the browser with OXVG on WASM; a napi/WASM parity test                              |

**First wave**: W0, W1, W2 and S1 have no dependencies and can start at
once.

### Conventions for every session

- Follow `AGENTS.md` (Bun, one commit per logical change, linear history,
  full validation before handoff).
- `packages/site` is private: no changesets for it. Changes to published
  packages that come out of this work (bugs found while building demos) get
  their own commits and changesets.
- Screenshots of visual work in PR descriptions (`gh pr create --attach`).
- Read this brief first; propose changes to it in the PR rather than
  diverging silently.

---

## Decisions

1. **Typeface: Jost**, kept swappable for a licensed Futura.
2. **Storybook location: `/storybook/`** on the same domain.
3. **Stage history: linear.** A new edit after undo discards the undone
   steps.
4. **Shared links never carry code** (see “Sharing”).
5. **Scope: launch first, Stage as a follow-up.** Launch is W3, W4, W6, W7
   and W8. W5 (Stage UI) follows. This costs little extra work because the
   Playground already stores instances as the Stage’s `NodeSpec`s and the
   Stage core is built: launch leaves out the `/stage` route and the “Put
   on stage” buttons, and W5 adds them. W9 (the SVG playground) also comes
   after launch; W7’s smaller svg-react demo covers the package until then.
6. **Published packages don’t change to serve a demo.** A change to a
   package has to stand on its own: as clean and easy to follow as the code
   it replaces, or useful beyond the site. Otherwise the site adapts the
   unchanged source at build time. W9 does this. The site’s Vite config
   aliases `node:path`, `node:crypto` and `@oxvg/napi` in the plugin’s
   source to small browser modules. The `@oxvg/napi` stand-in loads
   `@oxvg/wasm` and translates its config, because the two bindings spell
   jobs differently (`extend('Default')` vs `'default'`, a tagged vs a
   plain `prefixIds.prefix`, and more; reported upstream). A site test runs
   the plugin’s fixtures through both bindings and requires identical
   output, so an OXVG upgrade that moves either one fails there.
