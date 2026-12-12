# @acusti/dropdown

[![Open on npmx.dev](https://npmx.dev/api/registry/badge/version/@acusti/dropdown)](https://npmx.dev/package/@acusti/dropdown)
[![minzip size](https://bundlebadge.acusti.ca/minzip/@acusti/dropdown)](https://bundlebadge.acusti.ca/package/@acusti/dropdown)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/dependencies/@acusti/dropdown)](https://npmx.dev/package/@acusti/dropdown)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/downloads-month/@acusti/dropdown)](https://npmx.dev/package/@acusti/dropdown)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/updated/@acusti/dropdown)](https://npmx.dev/package/@acusti/dropdown)

`Dropdown` is a React component that renders a menu-like UI with a trigger
that the user clicks to disclose a dropdown anchored to that trigger. The
body of the dropdown can include any DOM. Dropdowns also compose: nest a
`Dropdown` inside another dropdown’s body to create a submenu, or wrap
sibling dropdowns in the `Menubar` component to combine them into a
multi-menu bar, like the system menu in the top toolbar of macOS.

The three primary design goals for the existence of this component:

1. **Best-in-class UX** (inspired by macOS native menus) with excellent
   keyboard support
2. **Best-in-class DX** with the simplest possible API:
    1. To create a dropdown with a `<button>` trigger, pass in a single
       child element with the body of the dropdown
    2. To create a dropdown with a custom trigger, pass in exactly two
       child elements; the first is the trigger, the second is the body of
       the dropdown
    3. To create a dropdown with a list of items as the body, use the
       `data-ukt-item` boolean to mark dropdown items, or use
       `data-ukt-value="foo"` to specify that an element is a dropdown item
       and the value of that item at the same time (otherwise, the value is
       the text content of the dropdown item element)
    4. To create a submenu, nest a `Dropdown` inside the dropdown body (or
       author the equivalent [`data-ukt-submenu` markup](#submenus)
       directly)
    5. To combine dropdowns into a menubar, wrap them in
       [`<Menubar>`](#menubar)
    6. To style your dropdowns, use CSS; there is a
       [collection of CSS custom properties](#css-custom-properties) used
       internally to style them if that works best for you, or just
       override the minimal default CSS as appropriate
3. **Lightweight bundle size** with the bare minimum of dependencies (see
   minzipped size above)

See the [storybook docs and demo][] to get a feel for what it can do.

[storybook docs and demo]:
    https://uikit.acusti.ca/storybook/?path=/docs/uikit-controls-Dropdown--docs

## Installation

```bash
npm install @acusti/dropdown
# or
yarn add @acusti/dropdown
```

Requires React 19.2 or later (`react` and `react-dom` are peer
dependencies).

## Quick Start

```tsx
import Dropdown from '@acusti/dropdown';
import { useState } from 'react';

// Searchable dropdown with a generated combobox trigger (single child)
function SimpleDropdown() {
    const [selected, setSelected] = useState('Option 1');

    return (
        <Dropdown
            isSearchable
            label="Option"
            value={selected}
            onSubmitItem={({ value }) => setSelected(value)}
        >
            <ul>
                <li data-ukt-value="Option 1">Option 1</li>
                <li data-ukt-value="Option 2">Option 2</li>
                <li data-ukt-value="Option 3">Option 3</li>
            </ul>
        </Dropdown>
    );
}

// Custom trigger (pass two children: trigger first, body second)
function CustomTrigger() {
    return (
        <Dropdown
            onSubmitItem={({ value }) => console.log('Action:', value)}
        >
            <button>Actions</button>
            <ul>
                <li data-ukt-item>Duplicate</li>
                <li data-ukt-item>Delete</li>
            </ul>
        </Dropdown>
    );
}
```

```tsx
import Dropdown, { Menubar } from '@acusti/dropdown';

// Submenus (nested dropdowns) combined into a menubar
function AppMenu() {
    return (
        <Menubar>
            <Dropdown
                onSubmitItem={({ value }) => console.log('File:', value)}
            >
                File
                <ul>
                    <li data-ukt-item>New</li>
                    <li data-ukt-item>Open…</li>
                    <Dropdown label="Open Recent">
                        <ul>
                            <li data-ukt-item>project-a</li>
                            <li data-ukt-item>project-b</li>
                        </ul>
                    </Dropdown>
                </ul>
            </Dropdown>
            <Dropdown
                onSubmitItem={({ value }) => console.log('Edit:', value)}
            >
                Edit
                <ul>
                    <li data-ukt-item>Undo</li>
                    <li data-ukt-item>Redo</li>
                </ul>
            </Dropdown>
        </Menubar>
    );
}
```

### Key Props

- **`children`** (`ReactNode`, required): Pass a single child for the
  dropdown body (renders a default `<button>` trigger, or a search input
  when `isSearchable` is true), or two children where the first is the
  custom trigger and the second is the body. Mark selectable items with
  `data-ukt-item` or `data-ukt-value`.
- **`value`** (`string | ItemValue`): The dropdown’s controlled value (a
  bare string matching an item’s `data-ukt-value`, or an
  [`ItemValue`](#item-types) `{ label, value }` pair). Marks the matching
  item as selected when the menu opens (skipping `onSubmitItem` if
  re-submitted), and sets the search input’s value when `isSearchable` is
  true.
- **`onSubmitItem`** (`(payload: Item) => void`): Called when the user
  submits a leaf item by clicking or pressing Enter or Space. Receives an
  [`Item`](#item-types) with `{ value, label, element, event, path }`.
- **`isSearchable`** (`boolean`, default `false`): Renders a searchable
  combobox trigger that filters and ranks items with `@acusti/matchmaking`.
- **`allowCreate`** (`boolean`, default `false`): Allows submitting a new
  value typed into a searchable dropdown even when it doesn’t match any
  existing item.
- **`hasItems`** (`boolean`, default `true`): Set to `false` when the
  dropdown body holds arbitrary interactive content (such as a form)
  instead of selectable items — turns off item navigation, sets
  `role="dialog"` (unless `isSearchable`), and keeps the popup open on
  clicks inside.
- **`keepOpenOnSubmit`** (`boolean`, default `!hasItems`): Keeps the
  dropdown open after an item is submitted, useful for multi-select menus.
- **`openOnHover`** (`boolean`, default `false`): Opens the dropdown when
  the pointer enters the trigger instead of requiring a click.
- **`label`** (`ReactNode`): Content rendered in a `<label>` beside a
  top-level dropdown’s trigger, or as the trigger label for a nested
  submenu.

## Layout Model

`Dropdown` uses CSS anchor positioning for placement and prefers a
CSS-first sizing model:

- The trigger is the anchor
- The dropdown body is an anchored shell
- The inner content region becomes scrollable only when the content exceeds
  the available space
- The body opens in its authored direction whenever it fits there, falling
  back through the other placements in order and only squeezing-to-scroll
  when it fits nowhere at its natural size (see
  [Changing the Default Direction](#changing-the-default-direction))

This means the dropdown tends to:

- stay content-sized when the contents are small
- open in the direction you asked for, as long as that side can hold it
- expand to the available viewport space, and become scrollable, only when
  the contents exceed the room the chosen side has

Internally, the dropdown renders:

- `.uktdropdown-body` as the anchored outer shell
- `.uktdropdown-content` as the scrollable inner region with default
  padding

Custom padding and overflow styling belongs on the content region, not the
outer shell. Note that `.uktdropdown-content` already applies default
padding (the `--uktdd-body-pad-*` custom properties, listed under
[CSS custom properties](#css-custom-properties)), so your body element does
**not** need its own padding:

```tsx
// ✗ Don’t double-pad — the content region already has padding
<Dropdown>
    <button>Open</button>
    <div style={{ padding: 16 }}>…</div>
</Dropdown>

// ✓ Override default padding via CSS variables if needed
// .my-dropdown { --uktdd-body-pad-block-start: 16px; /* etc */ }
```

For the most reliable anchor-positioning behavior:

- pass exactly two children when you need a custom trigger
- ensure the trigger resolves to a stable DOM element
- keep the trigger first and the dropdown body second
- prefer CSS variable overrides over custom `top`/`left`/`right` inset
  rules

The body renders in the top layer using the
[Popover API](https://developer.mozilla.org/en-US/docs/Web/API/Popover_API),
which is what makes the anchor positioning robust. A top-layer element’s
containing block is always the viewport, so an ancestor with a `transform`,
`scale`, `filter`, `backdrop-filter`, `perspective`,
`will-change: transform`, or `contain` can’t capture the `position: fixed`
body. Were the body a normal descendant instead, any such ancestor would
become its containing block and its placement math would be measured
against that box rather than the viewport — `position-try` fallbacks stop
firing, and the base `position-area` can even resolve to the wrong side.
Because the body is in the top layer, none of that applies and no
consumer-side de-transforming is needed. The body uses `popover="manual"`,
so this component keeps control of dismissal: outside-click, focus, and
iframe handling are unchanged, and a searchable trigger’s input stays open
while you interact with it.

For placement recipes, see
[Placement Customization](#placement-customization-with-css-variables)
below. If your trigger sits near the right edge of the viewport, the
[End-Aligned, Content-Sized Menu](#end-aligned-content-sized-menu) example
is the one you want.

## Color Scheme

The default colors are drawn from CSS system colors (`Canvas`,
`CanvasText`, `Highlight`, `HighlightText`) rather than fixed light-mode
values, so the dropdown looks native in whichever color scheme is in
effect.

The tints layered over the body — `--uktdd-body-bg-color-selected`,
`--uktdd-body-border-color`, and `--uktdd-body-bg-color-path` — are
`color-mix()` blends that derive from the body’s own foreground and
background rather than from `CanvasText`/`Canvas` directly, so theming the
surface carries them with it: set `--uktdd-body-color` and
`--uktdd-body-bg-color` and the selected tint, hairline border, and
active-path step all re-derive from the pair you set. That matters because
a `var()` inside a custom property is substituted where that property is
declared, so a `:root` default blended against `CanvasText` would freeze to
the ambient color scheme before a consumer’s override could reach it — a
dark menu on a light page would keep a black hairline it can’t show. Each
one is still a plain custom property, so setting it directly overrides the
derived default outright. `--uktdd-body-box-shadow` is the exception — a
fixed `rgba(0, 0, 0, 0.25)` rather than a scheme-aware mix, since mixing in
`CanvasText` turns it into a diffuse white glow in dark mode instead of a
shadow. `color-scheme` (set via `--uktdd-color-scheme`, unset by default)
is left to inherit from the host page rather than forced to `light dark`:
the popover is page content, not OS chrome, so it matches whatever scheme
the page itself has opted into — light, if the page hasn’t adopted dark
mode — rather than following the OS/browser preference regardless of the
page. Set `--uktdd-color-scheme` to `light dark` (or `light`/`dark`) to
follow the user’s preference irrespective of the host page instead.
Override any of the `--uktdd-body-bg-color*` / `--uktdd-body-color*` /
`--uktdd-body-box-shadow` custom properties to theme it further.
`--uktdd-menubar-trigger-bg-color-active` blends against `currentColor`
instead, so it stays visible against a menubar trigger that the consumer
has styled with its own background, independent of the page’s color scheme.

`--uktdd-trigger-bg-color` fills the trigger the dropdown renders (the
button, or the search field of a searchable dropdown), and
`--uktdd-trigger-color` sets its text color. Set them on the dropdown,
through `style`, or on an ancestor, so the fill can follow state:

```tsx
<Dropdown style={{ '--uktdd-trigger-bg-color': color }}>…</Dropdown>
```

Either works on its own: a fill without a text color, or a text color
without a fill. With only the fill set, the text is black or white,
whichever contrasts more with it, through `contrast-color()` where it’s
supported; set `--uktdd-trigger-color` to choose the text color yourself:

```tsx
<Dropdown
    style={{
        '--uktdd-trigger-bg-color': color,
        '--uktdd-trigger-color': textColor,
    }}
>
    …
</Dropdown>
```

While neither is set, the trigger keeps whatever background and text color
the browser or your own styles give it. While one is set, it wins over
element-level styles, resets such as Tailwind’s preflight, and layered
rules, but your own unlayered rules for `.uktdropdown-trigger` win over it.
The default text color follows `--uktdd-trigger-bg-color`, not a background
your own styles set. It also ignores transparency: to show no fill, leave
the property unset rather than setting `transparent`, and set the text
color along with a translucent fill. While either is set, a search field’s
placeholder takes a fainter version of the trigger’s text color, and a
disabled trigger is dimmed.

The properties inherit, so you can set them on the dropdown or any
ancestor, but not on the trigger itself, since the queries that apply them
ask the trigger’s parent. A dropdown nested in another’s body doesn’t
inherit them from outside that body, from the outer dropdown or any
ancestor: set them on the nested dropdown itself. A custom trigger gets the
colors if it has the `uktdropdown-trigger` class, as with the
[trigger chevron](#the-trigger-chevron).

## Browser Support

`Dropdown` relies on two web-platform features, both now
[Baseline](https://web.dev/baseline) across Chrome, Edge, Firefox, and
Safari:

- **CSS anchor positioning** (`anchor-name`, `position-area`,
  `@position-try`) places and re-flows the body —
  [Baseline 2026](https://developer.mozilla.org/en-US/docs/Web/CSS/anchor-name)
- the **Popover API** (`popover` plus `showPopover()`) renders the body in
  the top layer —
  [Baseline 2024](https://developer.mozilla.org/en-US/docs/Web/API/Popover_API)

These are _newly available_ Baseline features: they work in up-to-date
browser versions but not in ones predating that support, which the
component requires.

Safari places a body against a trigger that is `position: fixed` as if the
page hadn’t scrolled
([WebKit bug 295002](https://bugs.webkit.org/show_bug.cgi?id=295002)): once
the page has scrolled, the body opens away from the trigger by the distance
scrolled, and can land outside the window. A trigger in normal flow or
absolutely positioned isn’t affected, so a trigger that floats over the
page can be absolutely positioned and scroll with it instead. If a trigger
has to stay put while the page scrolls under it, test it in Safari on a
scrolled page.

The [trigger chevron](#the-trigger-chevron) also uses `clip-path: shape()`
([Baseline 2026](https://developer.mozilla.org/en-US/docs/Web/CSS/basic-shape/shape))
where it’s supported, for a stroke you can set, and falls back to an SVG
mask at the default stroke where it isn’t. Turning it off with
`--uktdd-trigger-icon: none` relies on container style queries
([Baseline 2026](https://developer.mozilla.org/en-US/docs/Web/CSS/@container#container_style_queries));
without them (Firefox before 151), the chevron is hidden but keeps its
space.

`--uktdd-trigger-bg-color` and `--uktdd-trigger-color` rely on container
style queries too; without them, the trigger keeps its own colors. The
default text color for a fill uses `contrast-color()`
([Baseline 2026](https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/contrast-color));
without it, the trigger keeps its own text color, so set
`--uktdd-trigger-color` along with the fill where that matters.

## API Reference

### Props

```ts
type Props = {
    /**
     * Boolean indicating if the user can submit a value not already in the
     * dropdown.
     */
    allowCreate?: boolean;
    /**
     * Boolean indicating if submitting with no item active emits an empty
     * value (i.e. clears the value). Only has an effect when the dropdown has a
     * text input to source that value from — a searchable dropdown’s search
     * input, or a text input inside a custom trigger. With no such input there
     * is no value to submit, so submitting with nothing selected is a no-op
     * regardless; clear such a dropdown with an explicit empty-valued item
     * instead. Defaults to true.
     */
    allowEmpty?: boolean;
    /**
     * Either a single React element (the dropdown body; the trigger is a
     * generated button, or a generated search input when isSearchable) or
     * exactly two renderable children: the trigger, then the body.
     */
    children:
        | ReactElement
        | [ReactNode, ReactNode]
        | readonly [ReactNode, ReactNode];
    /**
     * Applied to the dropdown root element. For a nested (submenu) Dropdown,
     * applied to its item element instead.
     */
    className?: string;
    /**
     * Prevents the dropdown from opening via user interaction: pointer,
     * Enter/Space, hover (props.openOnHover), typing in a custom trigger’s
     * text input, and Menubar navigation onto it alike. The generated trigger
     * carries the native disabled attribute; a custom trigger can be any
     * element, so it receives aria-disabled instead. Inside a Menubar the
     * member is skipped. A dropdown disabled while already open still closes
     * normally (as does one started open with props.isOpenOnMount, which
     * disabled doesn't override).
     */
    disabled?: boolean;
    /**
     * Whether the body is a list of selectable items (the default) or
     * arbitrary interactive content such as a form. hasItems={false} turns
     * off item selection and item keyboard navigation, gives the popup
     * role="dialog" (unless isSearchable), keeps it open on clicks inside
     * the body, and leaves Space and Enter pressed in the body to the
     * controls there. Defaults to true and isn’t inferred from the children.
     */
    hasItems?: boolean;
    /**
     * Renders the dropdown already open on mount. Uncontrolled: it sets only
     * the initial state.
     */
    isOpenOnMount?: boolean;
    /**
     * Renders the trigger as a text input (a combobox) that filters the items
     * as the user types, and the popup as a listbox.
     */
    isSearchable?: boolean;
    /**
     * For a nested (submenu) Dropdown, its item element. When unset, it is
     * an <li> inside a <ul>, <ol>, or <menu> and a <div> anywhere else,
     * decided by checking its container once it’s in the DOM. Setting this
     * skips that check, so the item mounts once and server output matches
     * the client; recommended for a body that isn’t a list, which otherwise
     * pays for the check on every open. Only a submenu Dropdown (one nested
     * in a dropdown where hasItems is true) reads it; anywhere else it is
     * ignored, with a warning.
     */
    itemAs?: 'div' | 'li';
    /**
     * Whether the dropdown stays open after an item is submitted, e.g. for a
     * multi-select. Defaults to !hasItems: a menu closes on submit, while a
     * hasItems={false} dialog stays open. In a hasItems={false} dropdown, a
     * submit is a form in the body being submitted, or Enter in a
     * single-line input that appears in the body with no form or in the
     * trigger.
     */
    keepOpenOnSubmit?: boolean;
    /**
     * A top-level Dropdown renders this as the text of a <label> next to the
     * trigger, not inside it. It also names the trigger and the popup. To put
     * a title inside the trigger, use two children, e.g.
     * <Dropdown>File<ul>…</ul></Dropdown>. With single child syntax, the
     * generated trigger is an empty button (a text input if isSearchable).
     * For a nested (submenu) Dropdown, this is the parent item’s content,
     * unless two children are passed, in which case the first child is used
     * instead.
     */
    label?: ReactNode;
    /**
     * The generated search input’s name. Only used when isSearchable is true.
     */
    name?: string;
    /**
     * Called whenever the highlighted item changes, with the same payload as
     * onSubmitItem.
     */
    onActiveItem?: (payload: Item) => void;
    /**
     * Applied to the dropdown root element. Ignored on a nested (submenu)
     * Dropdown, which has no root element of its own.
     */
    onClick?: (event: React.MouseEvent<HTMLElement>) => unknown;
    /**
     * Called after the dropdown closes. For a nested (submenu) Dropdown,
     * called when its submenu closes.
     */
    onClose?: () => unknown;
    /**
     * Applied to the dropdown root element. Ignored on a nested (submenu)
     * Dropdown, which has no root element of its own.
     */
    onMouseDown?: (event: React.MouseEvent<HTMLElement>) => unknown;
    /**
     * Applied to the dropdown root element. Ignored on a nested (submenu)
     * Dropdown, which has no root element of its own.
     */
    onMouseUp?: (event: React.MouseEvent<HTMLElement>) => unknown;
    /**
     * Called after the dropdown opens (on mount, when isOpenOnMount). For a
     * nested (submenu) Dropdown, called when its submenu opens.
     */
    onOpen?: () => unknown;
    /**
     * Called when an item is submitted (click, Enter, or Space). Parent items
     * (submenus) disclose rather than submit, so this fires for leaf items
     * only. A submit closes the dropdown 90ms later (unless the root dropdown
     * sets keepOpenOnSubmit), and the dropdown ignores any other submit in
     * that time, so this isn’t called twice for a double press. A press
     * released on an item submits from the click that ends the press (or a
     * task later if no click follows), so a popover="auto" shown from here
     * isn’t light-dismissed by that click; the payload’s event is the press’s
     * mouseup, which has finished dispatching by then. For a nested (submenu)
     * Dropdown, fires for submissions within its subtree only.
     */
    onSubmitItem?: (payload: Item) => void;
    /**
     * Opens the dropdown when the pointer hovers the trigger, and closes it a
     * short moment after the pointer leaves the trigger and body entirely (the
     * close is delayed so crossing the gap between them, or pausing over
     * either, doesn’t flicker-close it). Click and keyboard opening keep
     * working as usual alongside it.
     */
    openOnHover?: boolean;
    /**
     * The generated search input’s placeholder. Only used when isSearchable is true.
     */
    placeholder?: string;
    /**
     * Applied to the dropdown root element (for a nested (submenu) Dropdown,
     * its item element). Also accepts the component’s CSS custom
     * properties (e.g. `--uktdd-body-min-width`).
     */
    style?: StyleWithCustomProperties;
    /**
     * The generated search input’s tabIndex. Only used when isSearchable is true.
     */
    tabIndex?: number;
    /**
     * The dropdown’s controlled value. Pass a bare identifier when an item’s
     * stored value and its displayed label are the same, or a { label, value }
     * pair when they differ (e.g. a human-readable label shown for a stored
     * id) — the same { label, value } shape onSubmitItem reports back. The
     * value is used for change detection (skipping onSubmitItem when the
     * already-selected item is re-submitted); the label is shown as the search
     * input’s value when isSearchable is true. A bare identifier is resolved
     * to its label from the matching child’s data-ukt-value in the body — so
     * children whose value and label differ need no explicit label; a
     * { label, value } pair states it.
     */
    value?: ItemValue | string;
};
```

`Props` is also exported as `DropdownProps`, the name that pairs with
`MenubarProps`. `StyleWithCustomProperties` is `React.CSSProperties`
extended to accept the component’s `--uktdd-*` custom properties, and is
the type of both components’ `style` prop.

### Item Types

Both types are exported alongside the component:

```ts
/**
 * A { label, value } pair naming an item: `value` is the stored value (the
 * item’s data-ukt-value) and `label` is its displayed text. Accepted by the
 * value prop when an item’s value and label differ; also the shape of an
 * Item’s path entries.
 */
type ItemValue = { label: string; value: string };

type Item = {
    /**
     * The item element. Null when the submitted value came from a text
     * input rather than an item (a created value with allowCreate, or an
     * empty value with allowEmpty).
     */
    element: HTMLElement | null;
    /** The mouse, keyboard, or input event that activated or submitted the item. */
    event: Event | React.SyntheticEvent<HTMLElement>;
    /** The item’s visible text (or the input’s text when element is null). */
    label: string;
    /**
     * Ancestor parent items from the root level down to the item’s
     * immediate parent. Empty for top-level items.
     */
    path: Array<ItemValue>;
    /** The item’s data-ukt-value, or its label if it has none. */
    value: string;
};
```

### CSS custom properties

Every `--uktdd-*` custom property the component reads, with its default.
Set them on the dropdown (a class, or the `style` prop, which accepts
them), on an ancestor to theme a whole subtree, or on `:root` to theme
every dropdown on the page. Anything not listed here — the `--uktdd-anchor`
and `--uktdd-submenu-anchor` anchor names, and the `data-ukt-generated-id`
attribute — is internal.

Colors (see [Color Scheme](#color-scheme)):

| Property                                  | Default                                              |
| ----------------------------------------- | ---------------------------------------------------- |
| `--uktdd-color-scheme`                    | none (inherits the surrounding `color-scheme`)       |
| `--uktdd-body-bg-color`                   | `Canvas`                                             |
| `--uktdd-body-color`                      | `CanvasText`                                         |
| `--uktdd-body-bg-color-hover`             | `Highlight`                                          |
| `--uktdd-body-color-hover`                | `HighlightText`                                      |
| `--uktdd-body-bg-color-selected`          | `color-mix(in oklab, currentColor 6%, transparent)`  |
| `--uktdd-body-bg-color-path`              | 12% of the body color mixed into its background      |
| `--uktdd-body-color-path`                 | `currentColor`                                       |
| `--uktdd-body-border-color`               | `color-mix(in oklab, currentColor 15%, transparent)` |
| `--uktdd-body-box-shadow`                 | `0 8px 18px rgba(0, 0, 0, 0.25)`                     |
| `--uktdd-menubar-trigger-bg-color-active` | `color-mix(in oklab, currentColor 12%, transparent)` |
| `--uktdd-trigger-bg-color`                | none (the trigger keeps its own background)          |
| `--uktdd-trigger-color`                   | `contrast-color()` of the fill, where supported      |

Typography, sizing, and spacing:

| Property                        | Default                                   |
| ------------------------------- | ----------------------------------------- |
| `--uktdd-font-family`           | none (inherits the surrounding font)      |
| `--uktdd-body-buffer`           | `10px` (viewport inset for the max sizes) |
| `--uktdd-body-min-height`       | `30px`                                    |
| `--uktdd-body-max-height`       | `calc(100dvh - var(--uktdd-body-buffer))` |
| `--uktdd-body-min-width`        | `min(50px, 100%)`                         |
| `--uktdd-body-max-width`        | `calc(100dvw - var(--uktdd-body-buffer))` |
| `--uktdd-body-pad-block-start`  | `0.5em`                                   |
| `--uktdd-body-pad-block-end`    | `0.5em`                                   |
| `--uktdd-body-pad-inline-start` | `0.6875em`                                |
| `--uktdd-body-pad-inline-end`   | `0.6875em`                                |
| `--uktdd-body-gap`              | `0px` (trigger ↔ body)                    |
| `--uktdd-submenu-gap`           | `0px` (parent item ↔ submenu)             |
| `--uktdd-label-gap`             | `0.625em` (`props.label` text ↔ trigger)  |

The generated trigger’s chevron (see
[The trigger chevron](#the-trigger-chevron)):

| Property                      | Default                          |
| ----------------------------- | -------------------------------- |
| `--uktdd-trigger-icon`        | the built-in chevron (or `none`) |
| `--uktdd-trigger-icon-size`   | `0.7em` (the chevron’s width)    |
| `--uktdd-trigger-icon-stroke` | 2/17 of the size (`≈ 0.08em`)    |
| `--uktdd-trigger-icon-gap`    | `0.5em` (trigger text ↔ chevron) |
| `--uktdd-trigger-icon-rotate` | `0deg`                           |

Placement (see
[Placement Customization](#placement-customization-with-css-variables) and
[Submenu placement and styling](#submenu-placement-and-styling)):

| Property                                | Default                                                  |
| --------------------------------------- | -------------------------------------------------------- |
| `--uktdd-body-position-area`            | `block-end span-inline-end`                              |
| `--uktdd-body-position-try-fallback-1`  | `--uktdd-top-start`                                      |
| `--uktdd-body-position-try-fallback-2`  | `--uktdd-bottom-end`                                     |
| `--uktdd-body-fill-fallbacks`           | `--uktdd-fill-bottom, --uktdd-fill-top`                  |
| `--uktdd-submenu-position-area`         | `inline-end span-block-end`                              |
| `--uktdd-submenu-position-try-fallback` | `--uktdd-submenu-inline-start`                           |
| `--uktdd-submenu-fill-fallbacks`        | `--uktdd-submenu-fill, --uktdd-submenu-fill flip-inline` |

The `@position-try` placements the component ships, for use in the fallback
slots above: `--uktdd-top-start`, `--uktdd-top-end`,
`--uktdd-bottom-start`, `--uktdd-bottom-end`,
`--uktdd-submenu-inline-start`, the fills `--uktdd-fill-bottom`,
`--uktdd-fill-top`, `--uktdd-fill`, `--uktdd-fill-cover`, and
`--uktdd-submenu-fill`, and the no-op `--uktdd-noop`.

### Class names and data attributes

The DOM the component renders is styleable by these class names, which are
part of the public API along with the `data-ukt-*` attributes:

- `.uktdropdown` — the root, with the state classes `.is-open`,
  `.is-searchable`, and `.is-disabled`
- `.uktdropdown-trigger` — the generated trigger (a custom trigger keeps
  its own classes), whose `::after` is the [chevron](#the-trigger-chevron)
- `.uktdropdown-label` and `.uktdropdown-label-text` — the wrapper and text
  rendered for `props.label`
- `.uktdropdown-body` — the anchored popover shell, with `.has-items`
  unless `hasItems={false}`
- `.uktdropdown-content` — the padded, scrollable region inside the body
- `.uktmenubar` — the [`Menubar`](#menubar) root
- `data-ukt-item` and `data-ukt-value` mark items, `data-ukt-submenu` marks
  a [submenu](#the-data-ukt-submenu-protocol), and `data-ukt-active` marks
  the highlighted item at each open level (the styling hook for the
  highlight, alongside `aria-expanded` on open parent items and
  `aria-selected` on the selected option)

### The trigger chevron

The generated button trigger ends with a chevron that marks it as something
that opens. It’s an `::after` pseudo-element, so it adds no markup and
leaves the trigger’s accessible name alone, and it’s painted in the
trigger’s `currentColor`, so it follows the trigger’s text color (including
its disabled color). A searchable dropdown’s trigger is a text input, which
can’t have one, and [`Menubar`](#menubar) triggers don’t get one. A custom
trigger gets one only if it carries the `uktdropdown-trigger` class, since
the rule matches the class rather than the generated element.

The trigger is `white-space: nowrap`, like a native `<select>`, so the
chevron stays on the line with the label; a label too long for a
fixed-width trigger overflows it rather than wrapping. To let a long label
wrap, see the flex recipe at the end of this section.

The chevron is drawn with `clip-path: shape()`, so its stroke is a custom
property: `--uktdd-trigger-icon-stroke` sets it, and by default it stays
2/17 of `--uktdd-trigger-icon-size`, so resizing the chevron keeps its
weight in proportion. Browsers without `shape()` (it’s
[Baseline 2026](https://developer.mozilla.org/en-US/docs/Web/CSS/basic-shape/shape))
draw the same chevron as an SVG mask instead, at the default proportion,
ignoring `--uktdd-trigger-icon-stroke`. Its box is square and as wide as
the visible chevron, so `--uktdd-trigger-icon-size` is the chevron’s width
and `--uktdd-trigger-icon-gap` is the actual space between it and the text.
In a flex trigger, that gap adds to the trigger’s own `gap`; set it to `0`
there.

To use your own icon, set `--uktdd-trigger-icon` to an image: an SVG
`url()` or a gradient, used as a mask so it still takes the trigger’s color
(`--uktdd-trigger-icon-stroke` doesn’t apply to it). Crop its `viewBox`
tight to the icon horizontally and keep it square, or built-in side margins
will make it look smaller and further from the text than the size and gap
suggest:

```css
.uktdropdown-trigger {
    --uktdd-trigger-icon: url('/icons/my-chevron.svg');
}
```

A relative `url()` in this property resolves against the page, not your
stylesheet: the property is substituted in the dropdown’s own stylesheet,
which is inline. Use a root-relative, absolute or `data:` URL, or, for a
file next to your stylesheet, set the mask on the `::after` directly:

```css
.uktdropdown-trigger::after {
    clip-path: none;
    mask: url('./my-chevron.svg') center / contain no-repeat;
}
```

Set `--uktdd-trigger-icon-size` to suit the icon: cropped to its ink, a
dense icon reads larger than an outlined one at the same size (the
[`TriggerChevron` story][] uses `1em` for an arrow in a circle and `0.8em`
for a pointing hand). The box stays centered on the label at any size, but
the icon’s strokes scale with it, so a much smaller icon needs a heavier
`stroke-width` in its SVG to keep its weight.

[`TriggerChevron` story]:
    https://uikit.acusti.ca/storybook/?path=/docs/uikit-controls-Dropdown--docs#trigger-chevron

The default rules have the specificity of a bare element, so a class
selector overrides them regardless of stylesheet order.

The chevron is the trigger’s `currentColor`. Setting `color` on the
`::after` recolors it, but that color then also holds in forced colors
mode, where the trigger’s own text takes the forced color.

To remove the chevron, set `--uktdd-trigger-icon` to `none`, on a class or
inline through the dropdown’s `style` prop
(`style={{ '--uktdd-trigger-icon': 'none' }}`):

```css
.my-dropdown {
    --uktdd-trigger-icon: none;
}
```

This relies on container style queries
([Baseline 2026](https://developer.mozilla.org/en-US/docs/Web/CSS/@container#container_style_queries)).
Without them (Firefox before 151), the chevron is hidden but keeps its
space. `all: revert` on the trigger’s `::after` removes it in every
browser, and leaves the `::after` free for an indicator of your own.

In a full-width trigger, the chevron trails the centered label. To pin it
to the inline end with the label at the start:

```css
.uktdropdown-trigger {
    display: flex;
    align-items: center;
    gap: var(--uktdd-trigger-icon-gap);
}

.uktdropdown-trigger::after {
    margin-inline-start: auto;
}
```

The same rule lets a long label wrap while the chevron keeps its own
column: add `white-space: normal` and `text-align: start`, and use
`align-items: first baseline` to keep the chevron beside the label’s first
line.

## Usage Examples

### Basic List Dropdown

```tsx
import Dropdown from '@acusti/dropdown';

function StatesDropdown() {
    const handleSelection = (item) => {
        console.log('Selected:', item.value);
    };

    return (
        <Dropdown onSubmitItem={handleSelection}>
            <ul>
                <li>California</li>
                <li>New York</li>
                <li>Texas</li>
                <li>Florida</li>
            </ul>
        </Dropdown>
    );
}
```

### Searchable Dropdown

```tsx
function SearchableDropdown() {
    return (
        <Dropdown
            isSearchable
            placeholder="Search states…"
            label="Choose a state"
        >
            <ul>
                <li>Alabama</li>
                <li>Alaska</li>
                <li>Arizona</li>
                {/* ... more states */}
            </ul>
        </Dropdown>
    );
}
```

Picking an item, with the keyboard or the mouse, puts its label in the
input and keeps the focus there with the label selected, as a combobox
does: Tab moves on from the field, typing replaces the label and reopens
the list on the text typed, and ↑/↓ or Enter reopen it. The same goes for a
custom trigger that holds a text input.

A pick by touch or stylus puts the label in the input but leaves it
unfocused, since a focused input brings an on-screen keyboard back up. A
controlled input in a custom trigger shows the label only if `onSubmitItem`
sets its value to it, since the next render writes your value back. Typing
reaches the dropdown through an `onChange` on its root, so an input whose
`onChange` stops propagation keeps typing from opening the list.

### Custom Values with Data Attributes

```tsx
function FontWeightDropdown() {
    return (
        <Dropdown onSubmitItem={(item) => setFontWeight(item.value)}>
            <ul>
                <li data-ukt-value="100">Thin (100)</li>
                <li data-ukt-value="400">Regular (400)</li>
                <li data-ukt-value="700">Bold (700)</li>
                <li data-ukt-value="900">Black (900)</li>
            </ul>
        </Dropdown>
    );
}
```

### Allow Creating New Items

```tsx
function TagsDropdown() {
    const [tags, setTags] = useState(['react', 'typescript', 'dropdown']);

    const handleNewTag = (item) => {
        if (!tags.includes(item.value)) {
            setTags([...tags, item.value]);
        }
    };

    return (
        <Dropdown
            isSearchable
            allowCreate
            placeholder="Add or select a tag…"
            onSubmitItem={handleNewTag}
        >
            <ul>
                {tags.map((tag) => (
                    <li key={tag}>{tag}</li>
                ))}
            </ul>
        </Dropdown>
    );
}
```

### Multi-Select with Checkboxes

```tsx
function MultiSelectDropdown() {
    return (
        <Dropdown
            keepOpenOnSubmit
            onSubmitItem={({ label }) => {
                console.log('Selected color:', label);
            }}
        >
            <ul>
                <li>
                    <label>
                        <input type="checkbox" /> Red
                    </label>
                </li>
                <li>
                    <label>
                        <input type="checkbox" /> Blue
                    </label>
                </li>
            </ul>
        </Dropdown>
    );
}
```

### Open on Hover

```tsx
function HoverMenu() {
    return (
        <Dropdown openOnHover>
            <button type="button">Account</button>
            <ul>
                <li>Profile</li>
                <li>Settings</li>
                <li>Sign out</li>
            </ul>
        </Dropdown>
    );
}
```

Click and keyboard opening (Enter/Space while focused) still work —
hovering is an additional way in, not a replacement. Opening on hover
leaves focus where it is, while a click or a key moves it into the menu;
after a hover, the first key the menu handles brings focus in from the
trigger (see
[Focus and `aria-activedescendant`](#focus-and-aria-activedescendant)).
This makes the most sense for a dropdown whose body is inspectable at a
glance (a short menu, a preview card); for anything the user needs to click
into, keep the default click-to-open behavior so a stray hover doesn’t pop
it open.

### Dropdown with Interactive Content

For dropdowns whose body is a form (inputs, date pickers, buttons that
aren’t meant to submit a value), pass `hasItems={false}`. This disables the
item-selection keyboard model and, importantly, prevents clicks inside the
body from closing the dropdown via `onSubmitItem`.

```tsx
function InteractiveDropdown() {
    return (
        <Dropdown hasItems={false}>
            <button>Settings</button>
            <div>
                <label>
                    Full name:{' '}
                    <input
                        defaultValue=""
                        onChange={(value) =>
                            console.log('Full name:', value)
                        }
                        placeholder="Sally Ride"
                        type="text"
                    />
                </label>
                <label>
                    Email:{' '}
                    <input
                        defaultValue=""
                        onChange={(value) => console.log('Email:', value)}
                        placeholder="sally@ride.com"
                        type="email"
                    />
                </label>
            </div>
        </Dropdown>
    );
}
```

The body’s controls keep their own keys while the dropdown is open: Space
and Enter go to whatever has focus there. Space types a space into a text
field, toggles a checkbox, and presses a button; Enter adds a line break to
a textarea, submits the form around a text input, presses a button, and
follows a link. The same goes for whatever keeps focus outside the dropdown
while it’s open, as when it opened on hover. Escape closes the dropdown
unless focus is in a text field (a text input, a textarea, or an editable
element). On the trigger, Space and Enter open the dropdown and, unless
focus is in a text field or a checkbox there, close it again, as a click
there does. Once it is open, Enter in a textarea or an editable element
used as the trigger adds a line break there. Enter in a single-line input
used as the trigger is a submit, whether or not a form owns it: the
dropdown takes the key, so a form around the trigger isn’t submitted from
that input while the dropdown is open.

A `hasItems={false}` dropdown stays open until it is dismissed. Pass
`keepOpenOnSubmit={false}` to close it when its content is submitted. A
submit is a form in the body being submitted, by Enter in one of its inputs
or by its submit button, or Enter in a single-line input, either one in the
body that no form owns or one used as the trigger:

```tsx
<Dropdown hasItems={false} keepOpenOnSubmit={false}>
    Rename
    <form onSubmit={handleSubmit}>
        <label>
            Name <input name="name" required />
        </label>
        <button type="submit">Save</button>
    </form>
</Dropdown>
```

Unless the form opts out of validation (`noValidate`, or a submit button
with `formNoValidate`), its `submit` event doesn’t fire until the browser’s
validation passes, so the dropdown stays open while a required field is
empty. To keep it open after a submit that your own checks reject, call
`event.stopPropagation()` in the form’s `onSubmit` before it returns. A
check that finishes later, such as a server round trip or a form library
that validates asynchronously, can’t keep it open.

Enter in such an input, in the body or the trigger, counts the way a form
would count it: not when a handler has prevented the key, as a combobox
does to pick an option, and not when it commits an IME composition.

The dropdown closes 90ms after a submit and ignores any other submit in
that time. The form’s own `onSubmit` still runs for every submit.

When a submit closes the dropdown while focus is in its body, focus returns
to the trigger, as it does on Escape.

### Placement Customization with CSS Variables

Placement is best customized in CSS instead of props. The component exposes
CSS custom properties for the most common low-level placement controls:

- `--uktdd-body-position-area`
- `--uktdd-body-position-try-fallback-1` and
  `--uktdd-body-position-try-fallback-2` (the two author fallbacks, tried
  in order after the primary placement)
- `--uktdd-body-fill-fallbacks` (the last-resort fill placements, tried
  when the body fits nowhere at its natural size)
- `--uktdd-body-gap` (space between the trigger and the body)
- `--uktdd-body-min-height`
- `--uktdd-body-min-width`
- `--uktdd-body-max-height`
- `--uktdd-body-max-width`

Example:

```css
.settings-dropdown {
    --uktdd-body-position-area: block-end span-inline-start;
    --uktdd-body-position-try-fallback-1: --uktdd-top-end;
    --uktdd-body-position-try-fallback-2: --uktdd-bottom-start;
    --uktdd-body-gap: 8px;
}

.settings-dropdown .uktdropdown-body {
    inline-size: 18rem;
}
```

This approach keeps the public React API small while still allowing precise
placement and sizing control when a product surface needs it.

### Changing the Default Direction

`--uktdd-body-position-area` and its two fallback slots
(`--uktdd-body-position-try-fallback-1`,
`--uktdd-body-position-try-fallback-2`) always change together.
`--uktdd-body-position-area` is the primary placement, used whenever it
fits in the viewport — that’s what actually determines the direction a
dropdown opens by default. The fallback slots are tried in order only when
the primary placement doesn’t fit. Set all three together to ensure the
menu behaves the way you want it to in all possible contexts. If the new
direction has only one meaningful fallback (a centered menu, say), put it
in slot 1 and set slot 2 to the shipped no-op `--uktdd-noop` so it doesn’t
inherit that flip.

The four `@position-try` blocks the component ships (`--uktdd-top-start`,
`--uktdd-top-end`, `--uktdd-bottom-start`, `--uktdd-bottom-end`) are named
for the aligned edge, not the direction the body extends toward: `start`
opens with the body’s inline-start edge flush with the trigger’s
inline-start edge (extending toward inline-end), and `end` is the mirror
image. This also means they’re RTL-safe — `start`/`end` follow the
document’s writing direction the way `left`/`right` wouldn’t. The values
pair `block-start`/`block-end` with `span-inline-start`/`span-inline-end`
rather than `top`/`bottom` — `position-area` doesn’t allow mixing a
physical keyword on one axis with a logical one on the other — though
`block-start`/`block-end` read as `top`/`bottom` in the near-universal
horizontal-tb writing mode.

Pick the row matching the direction you want, and set the three CSS custom
properties to the corresponding values:

| Direction                           | `--uktdd-body-position-area`    | `…try-fallback-1`      | `…try-fallback-2`      |
| ----------------------------------- | ------------------------------- | ---------------------- | ---------------------- |
| Bottom, start-aligned (the default) | `block-end span-inline-end`     | `--uktdd-top-start`    | `--uktdd-bottom-end`   |
| Bottom, end-aligned                 | `block-end span-inline-start`   | `--uktdd-top-end`      | `--uktdd-bottom-start` |
| Top, start-aligned                  | `block-start span-inline-end`   | `--uktdd-bottom-start` | `--uktdd-top-end`      |
| Top, end-aligned                    | `block-start span-inline-start` | `--uktdd-bottom-end`   | `--uktdd-top-start`    |

(The `…try-fallback-N` columns are `--uktdd-body-position-try-fallback-1`
and `-2`.)

The two Top rows should also flip the last-resort fill pair to match
(`--uktdd-body-fill-fallbacks: --uktdd-fill-top, --uktdd-fill-bottom`) and
turn the trigger chevron up (`--uktdd-trigger-icon-rotate: 180deg`).

For example, to make a dropdown open upward and end-aligned (useful for a
trigger pinned to the bottom of the viewport, near the inline-end edge):

```css
.bottom-toolbar-dropdown {
    --uktdd-body-position-area: block-start span-inline-start;
    --uktdd-body-position-try-fallback-1: --uktdd-bottom-end;
    --uktdd-body-position-try-fallback-2: --uktdd-top-start;
    --uktdd-body-fill-fallbacks: --uktdd-fill-top, --uktdd-fill-bottom;
    --uktdd-trigger-icon-rotate: 180deg;
}
```

The fill line flips the last-resort fill pair to match the recipe’s
direction: when the body is too tall to fit anywhere at its natural size,
it fills and scrolls on the upward side first (more on the fill pair
below). The last line turns the [trigger chevron](#the-trigger-chevron) to
point in the recipe’s preferred direction. It’s static: when the primary
placement doesn’t fit and a fallback opens the body on the other side, the
chevron still points the preferred way.

See the [`DirectionRecipes` story][] for a live demo of all four.

[`DirectionRecipes` story]:
    https://uikit.acusti.ca/storybook/?path=/docs/uikit-controls-Dropdown--docs#direction-recipes

The primary placement wins whenever the body fits there at its natural
size, then the fallbacks are tried in order — the body opens in the
direction you asked for as long as that side can hold it, and never flips
to the opposite side just because the viewport happens to have more empty
space there. Only when the body fits in none of those placements do the
`--uktdd-body-fill-fallbacks` placements
(`--uktdd-fill-bottom, --uktdd-fill-top` by default) take over: the body
sizes itself to the block-axis space below the trigger — or above it,
whichever the pair lists first that has room — and lets the content scroll,
so it never overflows the viewport or covers the trigger. A dropdown that
opens upward should flip the pair
(`--uktdd-body-fill-fallbacks: --uktdd-fill-top, --uktdd-fill-bottom`) so
the last-resort fill also prefers the upward side. In these fill placements
the body spans the trigger (centered over it, shifted inward as needed to
stay on-screen) rather than keeping the primary placement’s edge alignment.
Submenus have their own last-resort fills
([`--uktdd-submenu-fill-fallbacks`](#submenu-placement-and-styling)) that
keep them beside the parent rather than covering it, so this pair applies
to the body alone.

In the fills, `--uktdd-body-min-height` marks a side as too cramped to
bother with: a fill whose side is shorter than it is rejected so the
roomier opposite side is tried. That floor is capped at the worst-case side
— half the viewport minus the trigger, the most a vertically centered
trigger can guarantee — so a min-height above half the viewport (honored in
full by the named placements) can’t reject both fills: the body fills the
roomier side and scrolls rather than overflowing.

There are exactly two author fallback slots by design. The
[CSS spec](https://drafts.csswg.org/css-anchor-position-1/#fallback-apply)
requires implementations to support at least five position options,
including the element’s base position, and `@acusti/dropdown` appends two
last-resort placements to the end, so that leaves two fallbacks that you
can specify, hence why they are exposed as two separate custom properties.
The two default slots are the single-axis flips of the primary (a block
flip and an inline flip); the mirror opposite diagonal is intentionally not
a slot, so that a trigger crammed into the corner diagonal to the primary
opening direction lands in a fill rather than a natural placement. See the
[recipes above](#changing-the-default-direction) for different common
placement scenarios. For a recipe with a single meaningful fallback (a
centered menu, say), set slot 1 and leave slot 2 as the shipped no-op
`--uktdd-noop`, so it doesn’t inherit the default’s flip.

### Trading Trigger Coverage for a Full-Height Menu

The block-side fills never cover the trigger, which bounds their height by
where the trigger sits. When the body already fits horizontally, the opt-in
`--uktdd-fill-cover` placement (in no default list) can trade that
guarantee away: it keeps the strict start-aligned inline edge (compose
`--uktdd-fill-cover flip-inline` for end alignment) and loosens the block
axis instead, sizing the body to the viewport’s full block size — covering
the trigger — so a too-tall menu gets the whole viewport to scroll in
rather than one side of it.

```css
.tall-menu {
    --uktdd-body-position-try-fallback-1: --uktdd-top-start;
    --uktdd-body-position-try-fallback-2: --uktdd-bottom-end;
    --uktdd-body-fill-fallbacks:
        --uktdd-fill-cover, --uktdd-fill-bottom, --uktdd-fill-top;
}
```

The cover fill is rejected whenever the body is too wide for the region
between the trigger’s inline-start edge and the viewport edge, so the
guaranteed pair still rescues corner triggers — but the pair must stay
within the evaluation budget: with three fills you get at most two author
fallback slots, for six position options total. That’s the ceiling every
current engine clears (Chromium evaluates exactly six; Safari and Firefox
go well beyond), though only five are spec-guaranteed — drop to one author
fallback if you want the whole list within that floor. Two caveats: don’t
use it on searchable dropdowns, since the body overlays the trigger’s input
while open; and while the body covers the trigger, clicking the trigger’s
position hits the body instead — dismiss with Escape or a click elsewhere
outside.

Use `--uktdd-body-gap` for the space between the trigger and the body. It
is applied as a symmetric `margin-block`, so the gap lands on whichever
side the body attaches to and auto-reverses when `position-try` flips the
body above the trigger. A margin establishes no containing block, so
`--uktdd-body-gap` is safe on dropdowns with submenus.

For an offset a gap can’t express — a horizontal nudge, or deliberately
overlapping the trigger — set `translate` on `.uktdropdown-body` directly.
A `translate` makes the body a containing block for its fixed-position
submenus, which constrains and clips them, so reserve it for dropdowns
without submenus.

### End-Aligned, Content-Sized Menu

For menus attached to controls near the right edge of the viewport, such as
an avatar menu in a fixed header, prefer customizing alignment only and let
the menu size itself from its contents.

```css
.avatar-menu {
    --uktdd-body-position-area: block-end span-inline-start;
    --uktdd-body-position-try-fallback-1: --uktdd-top-end;
    --uktdd-body-position-try-fallback-2: --uktdd-top-start;
}
```

This keeps the menu:

- aligned to the end edge of the trigger
- content-sized by default
- constrained only by the component’s max available space rules

Avoid hardcoding width for this pattern unless the product explicitly needs
a fixed-size menu.

### Centered Menus

To center a menu over its trigger, use a `span-all` tile, not a `center`
tile. A `center` tile is only as wide as the trigger, so a body wider than
the trigger always overflows it — and `position-try` refuses to select a
fallback that overflows, so a `bottom center` → `top center` setup never
flips. `span-all` centers over the trigger identically but spans the full
width, so it flips cleanly and clamps to the viewport near an edge. The
menu opens below by default and flips above only when it doesn’t fit below.
It has one meaningful fallback (the flipped centered placement), so set it
in slot 1 and leave slot 2 as the no-op — otherwise slot 2 keeps the
default’s corner flip and the menu can land off-center in a cramped
viewport:

```css
.centered-menu {
    --uktdd-body-position-area: bottom span-all;
    --uktdd-body-position-try-fallback-1: --centered-menu-top;
    --uktdd-body-position-try-fallback-2: --uktdd-noop;
}

/* define the flipped fallback in your own CSS */
@position-try --centered-menu-top {
    position-area: top span-all;
}
```

## Submenus

A `Dropdown` is a disclosure node: a trigger plus a disclosed list.
Disclosure nodes compose — nest them for depth (submenus), or wrap siblings
in [`Menubar`](#menubar) for breadth (a menu bar). A submenu is nothing
more than a `Dropdown` nested inside another dropdown’s body: the nested
dropdown renders as a **parent item**, an item that discloses a child menu
instead of submitting a value.

```tsx
import Dropdown from '@acusti/dropdown';

function FormatMenu() {
    return (
        <Dropdown label="Format" onSubmitItem={applyFormat}>
            <ul>
                <li data-ukt-item>Bold</li>
                <li data-ukt-item>Italic</li>
                <Dropdown label="Align">
                    <ul>
                        <li data-ukt-value="left">Left</li>
                        <li data-ukt-value="center">Center</li>
                        <li data-ukt-value="right">Right</li>
                    </ul>
                </Dropdown>
            </ul>
        </Dropdown>
    );
}
```

Submenu semantics:

- Parent items disclose; they never submit. `onSubmitItem` fires only for
  leaf items, and the payload’s `path` reports the leaf’s ancestor parent
  items (see the [`Item` type](#item-types) above), so leaves with the same
  value in different submenus are distinguishable.
- Submenus nest to arbitrary depth — a submenu body can itself contain
  nested dropdowns.
- A parent item highlights immediately when it becomes active — via pointer
  or arrow keys — and discloses its submenu after a short intent delay,
  with the highlight staying on the parent (macOS-style: moving quickly
  past parent items never flashes their submenus open, but pausing on one
  for even a moment shows its submenu). Activating a sibling closes it. →
  opens the submenu immediately and moves the highlight into it — see
  [Keyboard Navigation](#keyboard-navigation--accessibility).
- A parent item’s open state is carried by its `aria-expanded` attribute,
  which is also the styling hook for submenu visibility.
- With the pointer, an open submenu tracks mouse intent: moving diagonally
  from the parent item toward the submenu keeps it open even as the pointer
  crosses sibling items along the way (the macOS “safe triangle” between
  the pointer and the submenu’s near edge). Moving straight onto a sibling
  — or pausing mid-diagonal — switches to that item as usual.

### The `data-ukt-submenu` protocol

Like items, submenus are ultimately declared in the DOM. A nested
`Dropdown` renders this markup:

```html
<li data-ukt-item aria-haspopup="menu" aria-expanded="false">
    Align
    <ul data-ukt-submenu role="menu" popover="manual">
        …
    </ul>
</li>
```

The parent item is an `<li>` when the nested `Dropdown` sits inside a
`<ul>`, `<ol>`, or `<menu>`, and a `<div>` anywhere else (a body built from
`<div data-ukt-item>` items, say), so once mounted it is valid HTML in
either kind of body. The container is checked when the item enters the DOM,
and for a non-list container the item then remounts as a `<div>` before
paint — on every open, since the body unmounts on close. For a non-list
body, pass `itemAs="div"` to name the element up front and skip the check:
the item mounts once, the submenu body’s own mount effects run once, and
server output is valid too (without `itemAs`, a server-rendered
`isOpenOnMount` dropdown still ships the `<li>`). `className` and `style`
on the nested `Dropdown` land on that element either way.

You can author that markup directly instead of nesting a `Dropdown`
component; the two forms behave identically because the component form
compiles to the attribute form. Rules for direct authoring:

- the `data-ukt-submenu` element must be a descendant of its parent item
  element
- the submenu discloses in the top layer as a popover; the component sets
  `popover="manual"`, and the engine adds it if your markup omits it, so
  you don’t manage `display` (visibility follows the popover open state)
- in a level whose items include a submenu, mark all of that level’s items
  explicitly with `data-ukt-item` or `data-ukt-value`; purely flat levels —
  including flat submenu bodies — fall back to the automatic item-detection
  heuristic
- a parent item’s label is its text content excluding the submenu subtree

### Props on a nested Dropdown

Most props keep their meaning, scoped to the submenu:

- `label` (or the first of two children): the parent item’s content
- `onSubmitItem`: fires for submissions within that subtree only
- `onActiveItem`, `onOpen`, `onClose`: scoped to the submenu
- `disabled`: disables the parent item
- `className`/`style`: applied to the item element
- `itemAs`: the item element (`'li'` or `'div'`), skipping the container
  check described above and recommended for a non-list body; submenu-only,
  and ignored (with a warning) anywhere else, including a nested
  `hasItems={false}` `Dropdown`

Props that only make sense at the top level (`allowCreate`, `allowEmpty`,
`isOpenOnMount`, `isSearchable`, `keepOpenOnSubmit`, `name`, `openOnHover`,
`placeholder`, `tabIndex`, `value`, and the root-element event props
`onClick`, `onMouseDown`, `onMouseUp`) are ignored on a nested dropdown and
warn once per mount with `console.warn`, as the too-many-children message
does. A submenu already discloses on hover intent — see
[Submenus](#submenus) — so `openOnHover` has nothing to add there.

### Submenu placement and styling

Submenus reuse the dropdown’s anchor-positioning layout model: the expanded
parent item is the anchor, and the submenu opens at its inline-end,
top-aligned, falling back to the opposite side when out of bounds. Like the
body, a submenu renders in the top layer (`popover="manual"`), so its
containing block is the viewport — no ancestor (including the body’s own
top-layer box) can capture it and clip or shift its placement, which keeps
it flush to the parent item’s edge across browsers. Placement custom
properties follow the established naming scheme:

- `--uktdd-submenu-position-area` (default: `inline-end span-block-end`)
- `--uktdd-submenu-position-try-fallback` (default:
  `--uktdd-submenu-inline-start`; a single slot, not a list)
- `--uktdd-submenu-fill-fallbacks` (the last-resort fills for a submenu too
  tall to open beside its parent at natural size; default
  `--uktdd-submenu-fill, --uktdd-submenu-fill flip-inline` — a full-height
  fill on each inline side that anchor-centers on the block axis, so the
  submenu fills the viewport height beside the parent and scrolls rather
  than covering the parent menu, the way macOS never covers a parent with
  its submenu. Flip the pair for a submenu that opens `inline-start` by
  default. A submenu wider than the space on either side of its parent is
  the one case this default doesn’t handle; append
  `--uktdd-fill-bottom, --uktdd-fill-top` here to restore the
  parent-covering rescue if you need it)
- `--uktdd-submenu-gap` (space between the parent item and the submenu;
  applied as a symmetric `margin-inline`, the inline-axis counterpart to
  `--uktdd-body-gap`, so it auto-reverses when the submenu flips to the
  opposite side)

Parent items render a macOS-style disclosure chevron, drawn in CSS with the
item’s `::after` pseudo-element and colored with `currentColor` so it
follows the item’s highlight color. Restyle or remove it by overriding
`[aria-haspopup='menu']::after`.

Submenu bodies set `color: var(--uktdd-body-color)` (default: `CanvasText`)
explicitly — without it, an active parent item’s highlight text color would
inherit into its submenu’s items, because the submenu is the parent item’s
DOM child. Set `--uktdd-body-color` alongside `--uktdd-body-bg-color` when
theming menu colors.

The active path is fully styleable: `data-ukt-active` marks one item per
open level (a parent item stays active while you navigate its submenu), and
`aria-expanded="true"` marks open parent items. Submenu visibility is not a
`display` rule you own: each submenu is a `popover="manual"` element the
component shows and hides (via `showPopover`/`hidePopover`) as its parent
item expands and collapses, so it discloses in the top layer and the UA’s
`:popover-open` state controls whether it renders. Don’t set `display` on
`[data-ukt-submenu]` — it would fight that state.

Following macOS, the default styles distinguish the deepest active item —
the one keyboard input operates on — from its ancestors on the active path.
The deepest item gets the primary highlight
(`--uktdd-body-bg-color-hover`); an ancestor parent item — active with the
highlight deeper inside its submenu, or with the pointer anywhere inside
its open submenu, even over a separator or disabled item — gets a muted
highlight (`--uktdd-body-bg-color-path`, gray by default). Surfacing back
out with ← closes the submenu and restores the parent’s primary highlight.
The default rule, shown here for reference:

```css
/* an active item is on the path — not deepest — while a deeper
   highlight exists or the pointer is inside its submenu */
[data-ukt-active]:has([data-ukt-submenu] [data-ukt-active]),
[data-ukt-active]:has([data-ukt-submenu]:hover) {
    background-color: var(--uktdd-body-bg-color-path);
    color: var(--uktdd-body-color-path);
}
```

### Nested independent dropdowns

Submenus are a menu concept: a `Dropdown` becomes a submenu only when it’s
a menu nested inside another menu. Anything else nests as an
**independent** anchored dropdown — opening on click and selecting items on
click (no hover-disclosed parent item), with its interactions never
touching the outer dropdown. Two cases qualify:

- a `hasItems={false}` `Dropdown` (a dialog/popover) nested anywhere — e.g.
  an ℹ️ info popover next to an input in a form dropdown (below);
- any `Dropdown` nested inside a `hasItems={false}` dropdown — e.g. a
  self-contained picker embedded in a larger dialog, which keeps full
  click-to-select on its `data-ukt-value` items.

For example, an ℹ️ button next to an input in a form dropdown that opens an
info popover about the input:

```tsx
<Dropdown hasItems={false}>
    Preferences
    <div>
        <label>
            Width <input name="width" />
        </label>
        <Dropdown hasItems={false}>
            <button aria-label="About width">ℹ️</button>
            <p>Width accepts any CSS length.</p>
        </Dropdown>
    </div>
</Dropdown>
```

The nested dropdown owns its own interactions: opening it, clicking inside
it, and navigating it never close or submit the outer dropdown, and Escape
closes the innermost open dropdown first — a second Escape closes the outer
one.

## Menubar

`Menubar` combines sibling dropdowns into a single menu, like the system
menu in the top toolbar of macOS. Each dropdown’s trigger becomes a menubar
item. See the [Quick Start](#quick-start) for a complete example:

```tsx
import Dropdown, { Menubar } from '@acusti/dropdown';

<Menubar>
    <Dropdown>
        File
        <ul>…</ul>
    </Dropdown>
    <Dropdown>
        Edit
        <ul>…</ul>
    </Dropdown>
    <Dropdown>
        View
        <ul>…</ul>
    </Dropdown>
</Menubar>;
```

Write each member in the two-child form, with the title as the first child:
it becomes the trigger’s content. Passing the title as `props.label`
instead renders it as separate text beside an empty trigger, and a menubar
hides the chevron that trigger would otherwise show.

Menubar behaviors:

- renders `role="menubar"`, and each member’s trigger is a real
  `role="menuitem"` that the bar owns directly — the wrapper elements
  between them are neutralized with `role="none"`, since a generic element
  in between would leave the menubar owning no menu items at all. A
  searchable member is exempt from the `menuitem` role: its trigger is a
  `combobox`, so it keeps its own semantics rather than being mislabelled.
  Its wrappers are still neutralized, but note that a `combobox` isn’t
  valid menubar content in the first place — no markup arrangement fixes
  that, so a search field belongs **outside** the `<Menubar>` (a container
  mixing menus and other controls is a `toolbar`, not a menubar)
- the bar’s **menu items share a single tab stop**, as the APG menubar
  pattern expects: one `menuitem` trigger is tabbable and the rest are
  reached with ←/→. The tab stop follows the trigger you last focused, so
  tabbing away and back returns you where you were; it starts on (and falls
  back to) the first enabled member. A searchable member sits outside this
  — it’s a `combobox`, not a menu item, so it keeps its own native tab stop
  and never takes the bar’s. ←/→ inside its input stay caret movement, and
  the bar’s roving passes over it rather than landing in it
- at most one menu in the bar is open at a time
- opening a trigger’s menu (by click or keyboard) engages the bar
  (menu-mode). While engaged, hovering or focusing another trigger switches
  to that menu without a click, matching the macOS menu bar
- while engaged, hovering a non-menu control in the bar (e.g. a plain
  button placed alongside the dropdowns) closes the open menu but keeps the
  bar engaged, so hovering back onto a trigger reopens a menu; sliding
  across the gaps between triggers leaves the open menu alone
- a deliberate dismissal — **Escape**, a click outside the bar, or
  selecting an item — leaves menu-mode, after which hovering a trigger no
  longer opens its menu until a menu is opened again to re-engage the bar
- a `disabled` member is passed over rather than landed on, the way macOS
  skips a disabled menu: ←/→ move to the next enabled trigger, hovering it
  leaves the open menu alone, and if no other member is enabled the open
  menu simply stays put
- **←/→** move between menus, wrapping at the ends: with the bar focused
  they move focus between triggers, and while a menu is open they slide the
  open menu to the adjacent trigger — unless the active item is a parent
  item, in which case **→** dives into its submenu instead
- **↓/Enter/Space** open the focused trigger’s menu
- **Escape** closes the open menu — including any open submenus — and
  returns focus to its menubar item

The trigger of the open menu gets an active-state background so it reads as
selected, like the highlighted item in the macOS menu bar. The default
tints over whatever background the trigger already has (via
`--uktdd-menubar-trigger-bg-color-active`, applied to
`.uktmenubar .uktdropdown.is-open .uktdropdown-trigger`), so it works
regardless of how the trigger is styled; override the custom property, or
the rule itself, to restyle it.

`Menubar` supersedes the `group` prop that appeared in earlier versions of
the `Props` type: `group` was a string-ID way to associate dropdowns that
was never wired up, and composition expresses the relationship directly.

## Keyboard Navigation & Accessibility

The dropdown implements full keyboard navigation. The model has one rule:
navigate along the current menu level’s axis, dive into a submenu
perpendicular to it, surface back out with the opposite key. Menus are
vertical, so ↑/↓ navigate and →/← dive/surface; a menubar is horizontal, so
←/→ navigate and ↓ dives.

Keys operate on the **current level**: the level of the deepest highlighted
item. Note that this can be one level shallower than the deepest open
submenu — pausing on a parent item discloses its submenu after a short
intent delay while the highlight stays on the parent, and only → moves the
highlight into it.

- **Enter/Space**: Open the dropdown; with an item highlighted, select it
  (leaf items) or open its submenu (parent items). In the body of a
  `hasItems={false}` dropdown, they go to
  [the control that has focus](#dropdown-with-interactive-content) instead,
  and on its open trigger, outside a text field or a checkbox, they close
  it. In a closed dropdown’s text input trigger (a searchable dropdown’s
  input, or one in a custom trigger), Space types a space and opens it
- **Escape**: Close the dropdown entirely — including any open submenus —
  and return focus to the trigger (macOS-style; use ← to back out one level
  at a time)
- **Tab/Shift+Tab**: With focus in a menu, close it; Tab moves on past the
  dropdown, and Shift+Tab returns focus to the trigger
- **Arrow Up/Down**: Navigate between items in the current level; with ⌥ or
  ⌘ held, jump to the first/last item of that level
- **Arrow Right**: Open the highlighted parent item’s submenu (if not
  already disclosed) and highlight its first item; in a
  [`Menubar`](#menubar), if the highlighted item is a leaf, slide to the
  next menu instead
- **Arrow Left**: Close the highlighted item’s level and return to its
  parent item; in a `Menubar` with the highlight at the top level of a
  menu, slide to the previous menu
- **Home/End**: Jump to first/last item in the current level. Like ←/→,
  they stand down while a text input has focus (a searchable dropdown’s own
  input, or one inside a custom trigger), where they move the caret instead
- **Type characters**: Jump to the best-matching item in the current level.
  Typing into the text input trigger of a closed dropdown opens it at the
  best match for the text typed

While text is being composed with an IME, in a searchable dropdown’s input
or a text field in a custom trigger, the dropdown ignores every keydown
that the browser reports as part of the composition. With a Japanese IME,
the Enter that commits the text doesn’t submit (the next Enter is an
ordinary one), and the arrow keys and Escape don’t move the highlight or
close the dropdown. Other IMEs can report their keys differently.

For accessibility, the component focuses on semantic HTML structure and
keyboard navigation. It works best when you use appropriate HTML elements
in your dropdown content (like `<ul>` and `<li>` for lists, `<button>`
elements for actions, etc.).

The ARIA it adds is a best effort from what it can control: it annotates
the DOM it renders and the shapes it recognizes, but never overwrites a
value you pass. So when you provide a completely custom trigger, it is
possible to end up with ARIA that doesn’t hold together. The safest thing
if you go full custom is to take over the ARIA as well.

### ARIA attributes

The trigger automatically receives `aria-haspopup`, `aria-expanded`, and
`aria-controls` pointing to the open body. The component does its best to
also apply the correct roles and attributes with custom triggers, but if
you are customizing in that way, consider also providing the appropriate
ARIA. The popup role is chosen based on the dropdown’s mode:

- `aria-haspopup="listbox"` when `isSearchable` is true (combobox pattern —
  see below)
- `aria-haspopup="menu"` when `hasItems` is true (the default)
- `aria-haspopup="dialog"` when `hasItems={false}` (interactive content)

The open body element also receives a matching `role` and an `id` so screen
readers can associate the trigger with its popup. If your custom trigger
already specifies any of these ARIA props, your values win — the component
only fills in what you haven’t set.

The body is also named, via `aria-labelledby`, by whatever names the
trigger — required for the `dialog` role and worth having on the others, so
the popup is announced as “Alignment menu” rather than a bare “menu”. The
name comes from `props.label` when you pass one (always text, and the same
name the trigger takes), and otherwise from the trigger element itself. The
component fills in the trigger’s `id` for this; a custom trigger with an
`id` of its own keeps it, and the body points at that instead.

Two shapes end up with no name, both because the trigger has none to give:

- **A text input trigger.** `aria-labelledby` resolves a text input to its
  _value_, so pointing the popup at one would name it after whatever the
  user has typed. The component leaves the popup unnamed instead — for a
  searchable dropdown’s trigger (a text input by definition, generated or
  custom) and for a custom trigger that is itself an `<input>` or
  `<textarea>`. A text input _nested_ inside a custom trigger leaks its
  value the same way but isn’t detectable from the element alone, so it’s
  on you to pass `props.label` there.
- **An empty generated trigger**: single-child syntax with no `props.label`
  renders a `<button>` with nothing in it, which has no accessible name of
  its own to lend. This matters most for `hasItems={false}`, where the
  popup is a `dialog` and an unnamed dialog is an ARIA violation.

In both cases the trigger is unnamed too, and `props.label` fixes both at
once. (A custom trigger’s own `aria-label` names the trigger, but the popup
can’t inherit it — `aria-labelledby` would resolve the input to its value —
so pass `props.label` when you want the popup named as well.)

Item roles are filled in the same way when the body opens: items receive
`role="option"` in a searchable (listbox) dropdown or `role="menuitem"` in
a menu (always `menuitem` inside a submenu), and the `<ul>`/`<ol>`/`<menu>`
wrappers around them receive `role="presentation"` so the listbox or menu
owns its items directly rather than through an intervening list. A natively
interactive item (a button, link, or input) or one with a role you set
yourself keeps its own role.

Opening also reveals the current selection: the item matching `props.value`
becomes the active item (so keyboard navigation starts from the current
selection) and is scrolled into view. In a searchable (listbox) dropdown it
additionally receives `aria-selected="true"` (`aria-selected` isn’t valid
on a `menuitem`) — unless you author `aria-selected` on items yourself, in
which case the component leaves selection ARIA entirely to you, as with any
ARIA you set. The persistent tint on the selected item is themeable via the
`--uktdd-body-bg-color-selected` custom property. The tint is subtle by
design (a 6% mix), which `forced-colors` mode (Windows High Contrast)
reduces further, so we give the selected item an outline in `currentColor`,
scoped to `@media (forced-colors: active)`.

### The searchable trigger is a combobox

A searchable dropdown’s trigger declares `role="combobox"` together with
`aria-autocomplete="list"`, which describes what typing actually does here:
suggestions appear in the popup, and nothing is completed inline in the
input.

For a custom trigger, the role is filled in only when the trigger element
is a single-line text input. A trigger that merely wraps an input is left
alone. Same with a `<textarea>`, since a combobox is single-line. (A
textarea trigger still counts as a text input for naming, so it can’t name
the popup either.) As always, a `role` or `aria-autocomplete` you set
yourself wins.

### Focus and `aria-activedescendant`

The highlighted item is never focused itself: the highlight moves via a
`data-ukt-active` attribute, and the element that holds focus carries
`aria-activedescendant` pointing at the highlighted item, so a screen
reader announces each one. Which element that is depends on the trigger,
following the APG
[menu button example that uses `aria-activedescendant`](https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/examples/menu-button-actions-active-descendant/):

- **A trigger with a text input** (a searchable dropdown’s combobox, or a
  custom trigger that is or contains a text input) keeps focus for as long
  as the dropdown is open, since typing goes there, and carries
  `aria-activedescendant` itself.
- **Any other trigger** (the generated button, a custom trigger without a
  text input, or a `Menubar` item) hands focus to the popup when a click or
  a key opens it. The popup gets `tabindex="-1"` and carries
  `aria-activedescendant`, which ARIA doesn’t support on a `button` or a
  `menuitem`. A submenu’s items are descendants of the popup, so the popup
  points at them too. A `Menubar` that switches menus (←/→, or hovering
  another trigger) moves focus into the new menu only when focus is already
  in the bar.
- **Opening on mount (`isOpenOnMount`) or on hover (`openOnHover`)** leaves
  focus where it is. The keys still work, since the dropdown listens for
  them on the document, and the first one the menu handles (an arrow,
  Home/End, typeahead, Enter or Space) moves focus into the popup if focus
  is on the trigger or nowhere at all. A text field elsewhere that has
  focus keeps it.

Whichever element holds focus, closing the dropdown with focus inside it
(Escape, selecting an item, Tab, or a press released outside it) returns
focus to the trigger. Tab from the popup moves on past the dropdown, and
Shift+Tab stays on the trigger; from a control inside the popup, Tab moves
between controls as usual. When an item’s own action moves focus elsewhere,
such as into a dialog it opens, focus stays there. A `hasItems={false}`
dropdown’s popup is a dialog with no items to point at, so it never gets
`aria-activedescendant`, and opening it leaves focus on the trigger.

The reference is kept in sync however the highlight moves: arrow keys,
Home/End, typeahead, hover, diving into and out of submenus, and the
reveal-on-open above. It’s removed when nothing is highlighted and when the
dropdown closes, so it never dangles at an item that has unmounted.

Pointing at an item means items need ids, and the component mints them from
the same `useId` behind the trigger and body ids, suffixed with the item’s
**index path** — its index at each level from the root level down. So
`<bodyId>-2-1` is the second item of the submenu belonging to the third
top-level item. An item with an `id` of your own keeps it and is pointed at
as-is.

Ids are minted when an item becomes active rather than in the open-time
annotation pass, which means items rendered into an already-open body —
async-loaded, or filtered by your own search — get one too, even though
that pass doesn’t reach them.

Because an index path is a snapshot of a position, a generated id is
**re-derived every time its item becomes active**, so filtering or
reordering an open body doesn’t leave items holding ids that describe where
they used to be. Treat generated ids as internal: they’re minted and
consumed within a single open, and they move as your list moves. Ids you
set yourself are never touched or recomputed.

The indices come from the navigable items, so a disabled item shifts the
ids after it. If the highlighted item leaves the DOM entirely — filtered
away while the body is open — the reference is cleared rather than left
dangling.

Submenus and menubars extend the same pattern automatically:

- parent items receive `aria-haspopup="menu"` and `aria-expanded`, and
  their submenu container receives `role="menu"` and a linked `id`
- the `Menubar` container receives `role="menubar"`

As with the trigger, any of these you specify yourself win.

One deliberate deviation from the
[APG menu pattern](https://www.w3.org/WAI/ARIA/apg/patterns/menubar/): APG
specifies that Escape closes one menu level per press, while this component
closes the whole menu at once (matching macOS native menus and Radix UI).
Level-by-level closing is already covered by ←, so a one-level Escape would
be redundant; closing everything preserves Escape’s universal “dismiss this
context” meaning. The part of the APG guidance that matters for assistive
technology is kept: closing the menu always returns focus to the element
that opened it.
