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
  props panel and “Copy link” are disabled for a forked instance; “Reset”
  returns to spec mode. Two-way JSX↔props sync is explicitly out of scope:
  it is fragile and it is not what makes the experience good.
- **“Copy link”** shares the instance: its spec goes in the URL’s fragment
  as `#playground=…`, a name with an `=` so it can’t match an element’s id.
  The payload is the Stage’s link format, a document of that one node with
  an empty log, so the site has a single format. Copying also puts the link
  in the address bar, and a `Dropdown` under the button says so over the
  page, so that nothing moves to make room. The page is prerendered, so it
  hydrates with the example, then applies the link and scrolls to the
  Playground. A popover fixed to the top of the window says so, or that the
  link is damaged, until the visitor clicks anywhere or presses Escape. A
  link opened in a page already showing replaces the props, and any code
  being edited. A reload, or Back from another page, applies the link but
  keeps the scroll position the browser restores. “Reset” returns to the
  example and takes the link out of the URL. The checks are in “Sharing”
  below. svg-react’s Playground has no “Copy link”: a visitor’s SVG never
  goes in a link.

### 2. Live code editing

- Editor: CodeMirror 6 (small, modular, accessible) with TSX highlighting.
- **Highlighting** adds no library beyond the editor’s own Lezer. Every
  pane marks tokens with the `tok-*` classes of Lezer’s `classHighlighter`,
  styled by one shared stylesheet (`code.css`). Highlighted code always
  sits on ink, the one background its colours are checked against for
  contrast:
    - **The generated code view** is highlighted by a small lexer in the
      main bundle (`playground/tokenize.ts`, about 1 KB brotli), written
      for the TSX the printer emits: imports, the Example function, const
      statements with type arguments, and JSX with attribute strings and
      `{expressions}`. The printer doesn’t return segments itself, because
      it takes raw code for expressions and statements (the Dropdown demo’s
      handler, `useState<…>()`), which would need tokenizing anyway. A test
      holds the lexer’s classes to Lezer’s, character by character, for
      every registry entry and the printed variants. The prerendered HTML
      is highlighted before any JS runs.
    - **The editor** gets highlighting from CodeMirror, with the same
      classes.
    - **Code compiled at build time** (the Compiled tab’s examples, and
      W9’s example SVGs and components) is highlighted during the build
      with CodeMirror’s own parsers (`@lezer/javascript`, and `@lezer/xml`
      for SVG markup) through `@lezer/highlight`’s `highlightCode`, and
      ships as spans, so the browser runs no parser or highlighter for it.
    - **Output for the visitor’s own code** (the live Compiled tab, a
      pasted SVG’s panes) uses the same Lezer highlighter in the browser.
      Lezer’s core and its JavaScript parser are a chunk of their own
      (`lezer`), which the code editor and W9’s visitor chunk both import,
      so a pasted SVG doesn’t load CodeMirror; the XML and CSS parsers are
      in the visitor chunk, the only one that uses them.
    - **Not microlighter or the CSS Custom Highlight API**: both colour
      only once JS has run, which gives up the prerender for the panes
      every visitor sees, and the lexer and the editor already cover the
      rest.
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
  the binding. See #601 for sizes and loading. One build-time module (#619)
  serves every page: `virtual:compiled-sources` compiles each source in
  `getShippedSources()` (`src/live/sources.ts`) with the plugin’s options
  and diagnostics, highlights it, and keys the result by source text, not
  by demo. A page reads it with `getPrecompiled(source)` and renders it
  with `Highlighted`, so a demo that shows compiled code (W7’s before/after
  examples) adds its sources to `getShippedSources()` rather than compiling
  them itself.
- **Infinite loops**: the visitor’s code runs on the main thread, so a loop
  that never ends (often a half-typed one) would freeze the tab, and the
  reload that ends it would lose their code. A loop guard stops it instead
  (`src/live/loopGuard.ts`): after sucrase, `@lezer/javascript` (already in
  the editor’s chunk) finds every loop and a guard call goes at the head of
  its body, on the same line. Each evaluated version gets a guard of its
  own. Once its loops have run for a second without the browser running a
  task in between (turns of a loop that awaits a settled value add up,
  since they resume in microtasks), the guard throws, and the error shows
  at the loop’s line like any other. A loop that waits on a timer or an
  event each turn never trips it. The code isn’t kept in `sessionStorage`:
  what freezes the tab without a loop to guard (a regex that backtracks
  catastrophically, say) would freeze the reload that restored it too.
- **Sharing**: code the visitor typed runs in their own page, which is
  fine. Share links carry only declarative documents (specs and Stage
  logs), never free-form code. That alone doesn’t stop a link from running
  script: JSON props can express `dangerouslySetInnerHTML` or an iframe’s
  `srcDoc`. So a spec renders only the props its registry entry declares
  (see “Component registry”), and loading a link rejects any other prop.
  Loading a link also checks each value against its control’s kind (a
  `color` parses as a colour, a `css-length` as a length, a `date` as a
  date), so none of those can carry a `url(…)` into CSS or hand a component
  something it throws on. With that, opening someone’s link never runs code
  they wrote or loads from another server. If sharing edited code is added
  later, it runs in a sandboxed iframe.
    - **The loader is the one format check.** A spec’s render checks only
      what keeps its component from breaking (`getShapeError`), since the
      visitor’s own input reaches it with only the panel’s input checks (a
      half-typed colour or length doesn’t apply). The format and limit
      checks (`getValueError`, through `validateNode`) run only as a link
      loads, so the loader has to reach every value a link can write:
        - the starting document
        - the props each op in the log inserts or updates
        - the literal values in the link’s actions, which apply after the
          load: checked with `getValueError` as each action’s ops apply, or
          at load where the target’s type is already fixed then, with the
          first for any action whose target isn’t (an `update` aimed at
          `$parent` can move under a parent of another type before it
          fires)

        A Playground’s link holds one node, so its loader (`shareLink.ts`)
        checks that node’s props, and rejects a log, children, any action
        and a type other than the page’s Playground. The last two bullets
        are the Stage’s (W5).

    - **A string control takes any text**, a `url(…)` included, so CSS that
      reads one must not be able to load it. Dropdown’s `value` fills its
      trigger through a custom property, which only `background-color` may
      read, never the `background` shorthand; `e2e/share.e2e.ts` opens such
      links and expects no request.
    - **Values a link would reject.** A visitor’s own page takes values a
      link rejects: a value synced from an instance past its control’s cap
      (a 501-character InputText value), or, once an entry has a colour
      control, a colour CSS takes that isn’t a hex code or colour function
      (`tomato`). Decided by the user: the share step runs the link checks
      first, leaves out each value that fails (so its prop renders the
      component’s default for whoever opens the link), still makes the
      link, and tells the sharer which values it left out. Playground links
      do this (`createShareLink`), and the Stage’s are to do the same.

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
  log to rebuild the inverses, which also checks that its ops apply (the
  values are checked as in “Sharing” under Live code editing), and restores
  the cursor where the sharer left it. Leaving inverses out keeps links
  short (a remove’s inverse holds a whole subtree), and the fragment is
  never sent to the server, so long logs don’t hit request-line limits and
  shared documents stay out of server logs. `packages/stage/README.md` is
  the authority on these details.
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

- ★ **dropdown**: a trigger you can drag anywhere in the window, including
  into its corners. The panel reflows through anchor positioning. Toggles
  for `isSearchable`, `allowCreate`, `keepOpenOnSubmit`, `openOnHover`.
  Also the dropdown-that-spawns-dropdowns Stage starter. (No scrolling
  container: the panel is a top-layer popover placed against the window, so
  a container’s bounds never shape it.)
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
    - **Input**: example SVGs, a paste box and a file upload. A paste runs
      as `pasted.svg` and an upload keeps its file name. The plugin derives
      the component’s name (`SvgPasted`) and the per-file id prefix from
      that path.
    - **What runs where**: for the examples, the build makes every variant
      of the options ahead of time (`src/svg/examples.build.ts`), as the
      Compiled tab’s examples are compiled (see “2. Live code editing”):
      each optimized with the plugin’s `createOptimizer` on napi, each
      variant’s TSX from `generate.ts`, and each variant’s component as the
      plugin builds it, imported from a module of its own. So browsing the
      examples and changing their options runs none of the plugin’s code in
      the browser. The demo is a lazy chunk (about 7 KB gzip), kept out of
      the entry every page loads, and hydration keeps its prerendered HTML
      until the chunk arrives. For a paste or upload, `generate.ts` runs in
      the browser, in a chunk (`src/svg/visitor.ts`) loaded when the
      visitor points at or picks “Your SVG”. OXVG’s WASM is megabytes, so
      with `optimize` on it’s prefetched at idle priority only once they
      pick “Your SVG” or focus the paste box; the worker instantiates it
      the first time an SVG is optimized, and never with `optimize` off.
      While the visitor’s SVG is empty, half typed or invalid, the
      Playground keeps the last component that built, so the page doesn’t
      jump and its props survive a typo.
    - **Options**: `optimize` on or off, and the `svg` options `icon` and
      `dimensions` (on keeps the root’s width and height, off removes them
      and makes `icon` do nothing). The playground starts with `optimize`
      on and the rest at the plugin’s defaults. Custom `jobs` and
      `svgProps` are out of scope. The props panel already sets the root
      `<svg>`’s props at runtime, and `jobs` would need an editor for
      OXVG’s job schema.
    - **Three panes**, or a parse error with its line and column in place
      of the panes it stops:
        - **Original**: the SVG drawn in the page, above its markup, so
          `currentColor` takes the page’s colour as it would inlined (an
          `<img>` would draw it black, unseen on ink), and markup copied
          from a page’s inline `<svg>` without an `xmlns` still draws.
        - **Optimized**: the SVG, with both byte sizes and the saving.
        - **Component**: the module. Its TSX isn’t what an app ships, so it
          gets no size to compare.
    - **The component, live**: for an example, the plugin’s own build of
      it; for a visitor’s SVG, the generated module compiled with W4’s
      transform (`src/live/transform.ts`) and run with a `require` that has
      only `react/jsx-runtime`, the one import a generated module has. Both
      come with W3’s props panel and JSX view. The transform runs in the
      optimizer’s worker, because sucrase is CommonJS. Bundled for the page
      beside the live editor’s copy, it makes Rolldown split React and its
      own runtime out of the entry chunk, which the build refuses. The
      worker starts with the first visitor’s SVG that parses, whatever the
      options, but instantiates OXVG’s WASM only to optimize. A generated
      component takes the same props whatever the SVG, so one controls
      schema covers it. The props don’t have the same effect on every SVG,
      though, and the panel’s notes say how they act on the current one
      (`src/svg/traits.ts`):
        - **Colour** only changes an SVG that paints with `currentColor`,
          read from the parsed tree: a token in an attribute value, or CSS.
        - **Width** scales an SVG with a `viewBox` unless the component
          fixes its height (icon’s 1em, or a height that dimensions keeps),
          when it pads it instead; without a `viewBox` it crops or pads.
          The examples get the rendered height from the build
          (`examples.build.ts`); a visitor’s SVG needs the same rule in the
          browser.
        - **Options:** a note says when dimensions changes nothing for the
          SVG, judged by comparing the module with dimensions flipped.
    - **Rendered in the page, unisolated** (the maintainer’s decision, as
      for code typed in the editor): a pasted SVG’s `<script>`, an iframe
      in its `<foreignObject>` and its `<style>` rules all reach the page,
      and the styles can restyle the site and the examples. SVG input is
      code in this pipeline, so it never goes in a share link (Decision 4).
    - **The same pipeline as the build**: the plugin’s own `optimize.ts`
      and `generate.ts`, bundled for the browser unchanged (see Decision
      6), with OXVG from `@oxvg/wasm`. It uses the package’s **node build**
      (`dist/node/`), loaded in a Web Worker. The web build parses with
      `DOMParser`, which workers don’t have, and on input napi rejects it
      returns `""` instead of throwing. The node build uses OXVG’s own
      parser, matched napi on every input a reviewer tried (20, invalid
      ones included), and is the binary a Node test loads. Loading it this
      way is unofficial, so it depends on wasm-bindgen’s nodejs glue
      staying easy to shim. Vite 8 won’t do it by itself. The package
      doesn’t export the node `.wasm`, and bundling the glue (exported as
      `@oxvg/wasm/server`) stubs its top-level `require('fs')` and leaves
      `__dirname` undefined. In dev, pre-bundling it gives the glue its own
      copy of any module that holds the bytes. The site’s Vite plugin
      (Decision 6) handles all three, in a shape checked by hand in a
      Chromium worker, built and on the dev server (the parity test below
      runs the built worker in Node):
        - **`resolveId`/`load`**: the node `.wasm` resolves to its file, to
          load as a `?url` asset. The glue loads under a virtual id (its
          `.cjs` would make the bundler read it as CommonJS), wrapped as
          Node wraps CommonJS: a `require` that has only `fs`, and
          `__dirname` defined. That `fs` is a module that holds the bytes,
          receives them through a setter and returns them from
          `readFileSync`. It can’t await anything itself: the glue’s
          `require('fs')` is synchronous, so a top-level await there fails
          the build (`REQUIRE_TLA`).
        - **The await goes in the `@oxvg/napi` stand-in**, which
          `optimize.ts` already reaches through a dynamic `import()`. It
          fetches the `.wasm`, hands the bytes to the setter, then runs
          `await import('@oxvg/wasm/server')`, so the glue runs with the
          bytes in place.
        - **`config`**: excludes `@oxvg/wasm` from the dev server’s
          pre-bundling, so the dev server runs the same `load`.
    - **Cost**: the node build’s `.wasm` is 1.22 MiB and its glue 7.4 KiB,
      both brotli, in their own chunk. W9 adds the chunk to W8’s
      performance budget as a separate line.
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
  shapes and a thin top edge on each group, and never as text, with two
  exceptions: code highlighted on ink (see “Accessibility”), and the
  wordmark, a logo whose accessible name is “uikit”. Large flat blocks of
  colour are kept for one thing: a selected or current state (the current
  rail item is filled with its group colour, its shape turning ink).
  Smaller states (a selected option, the active timeline entry) may set ink
  on any of the three fills too. The fill is never the only cue (see
  “Accessibility”).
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

One exception, decided by the user: the notice of an opened share link has
a soft shadow, because it floats over the top of the page and has to read
as above it.

### Accessibility

- Cyan and yellow on white fail contrast (about 2:1 and 1.3:1), and magenta
  (about 3.7:1) passes only for large text, so no text is set in any of the
  three. Ink on a fill passes: about 14.5:1 on yellow, 8.9:1 on cyan and
  5.0:1 on magenta (4.9:1 for its P3 version). (Process magenta was chosen
  over `#ec008c` partly for this: ink on `#ec008c` is 4.3:1, short of AA.)
  The same ratios hold the other way round, so code highlighting sets the
  three as text on ink (`code.css`, which puts highlighted code on ink
  itself). Verify every text/background pair against WCAG AA.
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

The one exception is the link-preview images (`scripts/og.mjs`): resvg
reads neither WOFF2 nor a variable font’s weights, so they’re set in static
instances cut from the site’s font file, in `scripts/og-fonts/`. A swap
replaces those three files too (the README there says how).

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
  be left off by accident. The test skips every workspace marked `private`,
  like the docs and this site, since those are workspaces, not packages for
  users.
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

| #   | Workstream                    | Depends on                        | Output                                                                                                                                                                                                                                       |
| --- | ----------------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| W0  | Repo hygiene and grouping     | —                                 | Fixed stale references; README regrouped by the groups above                                                                                                                                                                                 |
| W1  | Site scaffold + design tokens | —                                 | `packages/site` with Vite, compiler plugin, styling, prerendering; Jost; colour, grid and type tokens; shell with left rail; `catalog.ts` and its completeness test; Netlify config with Storybook at `/storybook/`                          |
| W2  | Stage core (`packages/stage`) | —                                 | Document model, ops, inverses, log, cursor, coalescing, URL serialization, action-spec interpreter; full unit tests                                                                                                                          |
| W3  | Playground                    | W1                                | Component registry, controls schema, props panel built from kit components, JSX generation                                                                                                                                                   |
| S1  | Spike: in-browser transform   | —                                 | Done (#601): sucrase for the editor, the oxc React Compiler WASM binding for the Compiled tab                                                                                                                                                |
| W4  | Live code editing             | W3, S1                            | CodeMirror editor, transform, scoped eval, error boundary; live Compiled tab per S1 (#601)                                                                                                                                                   |
| W5  | Stage UI                      | W1, W2, W3                        | Stage canvas, “Put on stage”, timeline scrubber, replay, share link, dropdown-spawns-dropdowns starter                                                                                                                                       |
| W6  | Demos, Interface              | W3                                | Scenarios from the catalogue                                                                                                                                                                                                                 |
| W7  | Demos, Data + Toolchain       | W3 (W4 for the live compiler tab) | Parsing stream demo, matchmaking, uniquify/textual/css-values widgets, compiler before/after examples, svg-react and styling demos, “How this site is built” section                                                                         |
| W8  | Polish and launch             | W3, W4, W6, W7                    | Accessibility audit, contrast check, reduced motion, OG images, Storybook redirects, performance budget, the live editor’s infinite loops                                                                                                    |
| W9  | SVG playground                | W3, W4, W7                        | svg-react’s demo (W7) extended to pasted and uploaded SVGs: original, optimized and component panes; the plugin’s source bundled for the browser with OXVG’s node build in a worker; a napi/WASM parity test; its chunk added to W8’s budget |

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
- Security has one boundary: opening someone else’s share link (see
  “Sharing” under Live code editing). Anything the visitor types, pastes or
  picks runs in their own page, and if they wreck it, that’s their call. So
  controls and editors take what the visitor enters as is: no injection
  guards, allowlists or sanitizing, and no tests for them. Checks on that
  input are for UX, and good UX includes a page that doesn’t crash: a
  half-typed or malformed value should leave the demo working, within
  reason. The checks that run when a share link loads are the exception,
  and keep their tests.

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
   unchanged source at build time. W9 does this:
    - A small Vite plugin in the site’s config
      (`scripts/svg-react-browser.mjs`), with `config`, `resolveId` and
      `load` hooks, swaps `node:path`, `node:crypto` and `@oxvg/napi` for
      browser modules (`src/svg/`), only for importers under
      `packages/vite-plugin-svg-react/src/` and only in the browser.
      `resolve.alias` can’t be scoped that way, and the same config drives
      the prerender. `node:crypto` is a SHA-256 of its own, since
      `getIdPrefix` hashes synchronously and Web Crypto can’t. The same
      plugin loads OXVG’s node build (see W9’s entry in the demo
      catalogue).
    - The `@oxvg/napi` stand-in loads `@oxvg/wasm` and translates configs
      both ways, because the two bindings spell jobs differently: the
      presets (`'Default'` vs `'default'`), `convertColors.method`,
      `minifyStyles.usage` (`'True'` vs `true`), `prefixIds.prefix` (tagged
      vs plain), `removeComments.preservePatterns` (`[{ regex }]` vs the
      regexes alone), `sortAttrs.xmlnsOrder`, the `additionalNamespaces`
      that `extend` returns (a `Set` vs an array), and errors (an `Error`
      vs a string). Four differences aren’t spellings, and stay:
        - napi refuses any document with a DTD and the WASM build doesn’t,
          which the plugin never meets, since it blanks the prolog first.
        - napi refuses a job missing a parameter its types require, where
          the WASM build fills in the default.
        - Patterns (`removeComments.preservePatterns`, `removeAttrs.attrs`)
          are Rust regexes in napi and JavaScript `RegExp`s in the WASM
          build, so one can match differently or compile on one side only.
          A pattern the WASM build can’t compile throws a `SyntaxError`
          from inside the wasm and leaves a `RefCell` borrowed, so every
          later call panics.
        - The WASM build traps where napi doesn’t: on about 450 levels of
          nesting, which breaks the instance for every later call, and
          after a closepath followed by numbers, where it first grows its
          memory past 2 GB.

        An instance that threw anything but one of OXVG’s rejections can’t
        be trusted again, so the worker reports it as a crash and the
        client replaces it.

        This is to be reported upstream, with the web build’s two problems
        above and two inputs that take down napi itself (a closepath
        followed by numbers aborts on a 2 GiB allocation, and about 20,000
        nested groups segfault). Link the issue here once it exists, so W9
        can check whether the translation is still needed.

    - A site test runs a corpus through napi and through the stand-in and
      requires identical output, errors included: the plugin’s fixtures,
      the repo’s real SVGs (`packages/site/src/**`,
      `packages/docs/stories/assets/*`, `wordmark.svg`) and invalid input.
      It builds the worker as the site does and runs it in Node behind the
      page’s client, against the plugin’s own `createOptimizer` on napi, so
      it checks the binary and glue that ship, and an OXVG upgrade that
      moves either one fails there. A second test holds every spelling the
      stand-in translates to napi’s, and pins the DTD difference.
    - The site imports plugin files the package doesn’t export, so it
      depends on the plugin’s file layout and import list. When the plugin
      moves `createOptimizer` or adds a Node import, fixing the site is the
      site’s job, and the plugin isn’t held back for it. Site tests run in
      `bun run test`, so CI catches the break.
