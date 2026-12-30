# @acusti/dropdown

[![Open on npmx.dev](https://npmx.dev/api/registry/badge/version/@acusti/dropdown)](https://npmx.dev/package/@acusti/dropdown)
[![minzip size](https://bundlebadge.acusti.ca/minzip/@acusti/dropdown)](https://bundlebadge.acusti.ca/package/@acusti/dropdown)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/dependencies/@acusti/dropdown)](https://npmx.dev/package/@acusti/dropdown)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/downloads-month/@acusti/dropdown)](https://npmx.dev/package/@acusti/dropdown)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/updated/@acusti/dropdown)](https://npmx.dev/package/@acusti/dropdown)

`Dropdown` is a React component that renders a trigger and a body anchored
to it, e.g. a button that opens a menu, a search field that opens a list of
options, or a button that opens a small form. The items are your own
markup, marked with `data-ukt-*` attributes. Nest a `Dropdown` in another’s
body to make a submenu, and wrap dropdowns in `Menubar` to make a menu bar
like the one at the top of the screen in macOS.

Use it for action menus, menubars, pickers whose items need markup of their
own (swatches, icons, two-line items) and popover forms. For a plain choice
among strings in a form, a native `<select>` is simpler and needs no
JavaScript. A searchable dropdown highlights the best match as you type but
doesn’t hide the other items, so it isn’t a filtering combobox; to filter
the list, see [Filtering the list](#filtering-the-list).

It needs a browser with the Popover API and CSS anchor positioning (see
[Caveats](#caveats)).

See it [in action, with usage](https://uikit.acusti.ca/packages/dropdown/),
or try its props in the
[Storybook examples](https://uikit.acusti.ca/storybook/?path=/docs/uikit-controls-Dropdown--docs).

## Installation

```bash
npm install @acusti/dropdown
```

It needs React 19.2 or later (`react` and `react-dom` `^19.2`) as peer
dependencies.

## Quick Start

Pass two children, the trigger and the body, and mark each item with
`data-ukt-value`:

```tsx
import Dropdown from '@acusti/dropdown';
import { useState } from 'react';

const weights = [
    { label: 'Regular', value: '400' },
    { label: 'Bold', value: '700' },
    { label: 'Black', value: '900' },
];

export default function FontWeightPicker() {
    const [weight, setWeight] = useState('400');
    const current = weights.find((option) => option.value === weight);

    return (
        <Dropdown
            value={weight}
            onSubmitItem={({ value }) => setWeight(value)}
        >
            {current?.label ?? 'Weight'}
            <ul>
                {weights.map((option) => (
                    <li data-ukt-value={option.value} key={option.value}>
                        {option.label}
                    </li>
                ))}
            </ul>
        </Dropdown>
    );
}
```

### Key Props

- **`children`** (`ReactElement` or `[trigger, body]`): One child is the
  body, with a generated trigger. With two, the first is the trigger: text
  goes in a generated `<button>`, an element is used as is. See
  [Triggers](#triggers).
- **`onSubmitItem?`** (`(item: Item) => void`): Called when the user picks
  an item by click, Enter or Space; receives its `value`, `label`,
  `element`, `event` and submenu `path`.
- **`value?`** (`string | ItemValue`): The current value, matched against
  each item’s `data-ukt-value`. The matching item is highlighted on open,
  and picking it again doesn’t call `onSubmitItem`.
- **`label?`** (`ReactNode`): Text shown in a `<label>` beside the trigger;
  it also names the trigger and the popup.
- **`isSearchable?`** (`boolean`, default `false`): Makes the trigger a
  text input that highlights the best-matching item as you type. See
  [Searchable and allowCreate](#searchable-and-allowcreate).
- **`allowCreate?`** (`boolean`, default `false`): Lets a searchable
  dropdown submit typed text that matches no item.
- **`hasItems?`** (`boolean`, default `true`): Set to `false` for a body
  that’s a form or other controls rather than a list of items. See
  [Popover forms](#popover-forms).
- **`keepOpenOnSubmit?`** (`boolean`, default `!hasItems`): Keeps the
  dropdown open after a submit. It’s on by default for a
  [popover form](#popover-forms), so the user can submit a value and keep
  changing others; with items, it suits a multi-select.

## Usage

### Triggers

With a single child, the dropdown generates its trigger: an empty
`<button class="uktdropdown-trigger">`, or a text input with the same class
when `isSearchable` is set. Give it a name with `label`, which renders
beside the trigger rather than inside it.

With two children, the first is the trigger. If it’s text (like the
weight’s name in the Quick Start), it goes inside the generated button, so
it gets the [chevron](#chevron) and the
[trigger colors](#styling-and-color-scheme). If it’s an element, it’s used
as is, with its own classes; the dropdown adds `aria-haspopup`,
`aria-expanded`, `aria-controls` and an `id` unless you set them. Pass more
than two children and the dropdown warns; pass none and it throws.

### How items are found

Mark each item with `data-ukt-item`, or with `data-ukt-value="…"` to give
it a value. An item’s `value` is its `data-ukt-value`, or its text if it
has none, and its `label` is its text. Mark every item in a level, or none:
once a level has a marked item, its unmarked elements aren’t items. A level
that holds a [submenu](#submenus) has one marked item already, so mark the
rest of its items too. Add `aria-disabled="true"` to skip an item.

Without marks, the dropdown guesses: it descends from the body through
elements that have a single child, and the children of the first element
with more than one are the items, so the `<li>`s of a lone `<ul>` work. Two
things trip this up:

- A list with a single unmarked item has no items at all.
- Only a click on the item element itself counts. A click on a child of the
  item, such as a `<label>`, an icon or a checkbox, picks nothing.

Marked items have neither problem, so mark them.

### Searchable and allowCreate

With `isSearchable`, the trigger is a text input with `role="combobox"` and
the popup is a listbox. Typing opens the list and highlights the item that
best matches the text (a fuzzy match from
[`@acusti/matchmaking`](https://github.com/acusti/uikit/tree/main/packages/matchmaking)),
but every item stays in the list. Enter picks the highlighted item.

Picking an item puts its label in the input and keeps focus there with the
text selected, so typing replaces it and Tab moves on. A pick by touch or
stylus leaves the input unfocused, so the on-screen keyboard doesn’t come
back. The input shows the label of `value` (the label of the item whose
`data-ukt-value` matches it, or the `label` of an `ItemValue`), and a pick
writes the picked label. When `value` or its label changes, the input shows
the new label, even over text the user has typed. Any other re-render
leaves typed text alone. A text input in a custom trigger is yours to fill:
a pick writes the picked label into it, but a controlled input there shows
the picked label only if your `onSubmitItem` sets its value.

With `allowCreate`, Enter submits text that matches no item, with `element`
set to `null`. Typing then highlights only an item whose label starts with
the typed text (ignoring case), so the text you typed is what gets
submitted unless it’s the start of an item’s label. Enter in an empty input
with nothing highlighted submits an empty value, unless
`allowEmpty={false}`.

```tsx
import Dropdown from '@acusti/dropdown';
import { useState } from 'react';

export default function TagPicker() {
    const [tags, setTags] = useState(['react', 'typescript']);

    return (
        <Dropdown
            allowCreate
            isSearchable
            label="Tag"
            onSubmitItem={({ value }) => {
                if (value && !tags.includes(value))
                    setTags([...tags, value]);
            }}
            placeholder="Add or pick a tag…"
        >
            <ul>
                {tags.map((tag) => (
                    <li data-ukt-value={tag} key={tag}>
                        {tag}
                    </li>
                ))}
            </ul>
        </Dropdown>
    );
}
```

### Filtering the list

To show only the items that match, use a text input as the trigger, keep
its text in state, and render only the matching items, ranked here by
`sortByBestMatch` from
[`@acusti/matchmaking`](https://github.com/acusti/uikit/tree/main/packages/matchmaking),
which you install too (`npm install @acusti/matchmaking`):

```tsx
import Dropdown from '@acusti/dropdown';
import { sortByBestMatch } from '@acusti/matchmaking';
import { useState } from 'react';

const FRUITS = ['Apple', 'Apricot', 'Banana', 'Blueberry', 'Cherry'];

export default function FruitPicker() {
    const [text, setText] = useState('');
    const fruits = sortByBestMatch({
        excludeMismatches: true,
        items: FRUITS,
        text,
    });

    return (
        <Dropdown
            isSearchable
            label="Fruit"
            onSubmitItem={({ label }) => setText(label)}
        >
            <input
                onChange={(event) => setText(event.target.value)}
                placeholder="Pick a fruit…"
                value={text}
            />
            <ul>
                {fruits.map((fruit) => (
                    <li data-ukt-value={fruit} key={fruit} role="option">
                        {fruit}
                    </li>
                ))}
            </ul>
        </Dropdown>
    );
}
```

The input is controlled, so `onSubmitItem` puts the picked label in it.
Each item sets `role="option"` itself because the dropdown fills in item
roles only when it opens, so an item that comes back while it’s open, as
when the user deletes text, would have none.

### Item actions

Picking an item that is a button or link, or that holds exactly one
(`button`, `a[href]`, `input[type="button"]` or `input[type="submit"]`),
also clicks it, unless the click already reached it. So Enter on
`<li data-ukt-item><a href="/settings">Settings</a></li>` follows the link.
When the picked item’s value equals `value`, the dropdown only closes: it
doesn’t click the item or call `onSubmitItem`.

After a pick, the dropdown closes 90ms later and ignores any other pick in
that time, so a double press doesn’t submit twice. With `keepOpenOnSubmit`
it stays open and every pick goes through, which suits a multi-select:

```tsx
import Dropdown from '@acusti/dropdown';
import { useState } from 'react';

const colors = ['Red', 'Green', 'Blue'];

export default function ColorFilter() {
    const [selected, setSelected] = useState<Set<string>>(new Set());

    const toggle = (color: string) => {
        const next = new Set(selected);
        if (next.has(color)) {
            next.delete(color);
        } else {
            next.add(color);
        }
        setSelected(next);
    };

    return (
        <Dropdown
            keepOpenOnSubmit
            onSubmitItem={({ value }) => toggle(value)}
        >
            Colors
            <ul>
                {colors.map((color) => (
                    <li
                        aria-checked={selected.has(color)}
                        data-ukt-value={color}
                        key={color}
                        role="menuitemcheckbox"
                    >
                        <input
                            checked={selected.has(color)}
                            readOnly
                            tabIndex={-1}
                            type="checkbox"
                        />{' '}
                        {color}
                    </li>
                ))}
            </ul>
        </Dropdown>
    );
}
```

The checkbox only shows the state and the item toggles it, so a click
anywhere on the item, Enter and Space all work. Don’t pass `value` here:
the dropdown would skip `onSubmitItem` for the matching item.

### Popover forms

For a body that holds a form or other controls, pass `hasItems={false}`.
The popup becomes a `dialog`, clicks inside it never pick or close
anything, and `onSubmitItem` isn’t called. Space and Enter go to the
control that has focus, and Escape closes the dropdown unless focus is in a
text field.

```tsx
import Dropdown from '@acusti/dropdown';

declare function rename(name: string): void;

export default function RenameButton() {
    return (
        <Dropdown hasItems={false} keepOpenOnSubmit={false}>
            Rename
            <form
                onSubmit={(event) => {
                    event.preventDefault();
                    const data = new FormData(event.currentTarget);
                    rename(String(data.get('name')));
                }}
            >
                <label>
                    Name <input name="name" required />
                </label>
                <button type="submit">Save</button>
            </form>
        </Dropdown>
    );
}
```

Such a dropdown stays open until it’s dismissed. With
`keepOpenOnSubmit={false}`, it also closes when its content is submitted: a
form in the body is submitted, or Enter is pressed in a single-line input
that no form owns, in the body or in the trigger. A form’s `submit` event
waits for the browser’s validation, so the dropdown stays open while a
required field is empty. To keep it open after a submit that your own
checks reject, call `event.stopPropagation()` in the form’s `onSubmit`; a
check that finishes later, like a server round trip, can’t keep it open.

A `Dropdown` nested in a `hasItems={false}` body, or a `hasItems={false}`
`Dropdown` nested anywhere, is independent rather than a submenu: it opens
on click, and nothing done inside it closes or submits the outer dropdown.

### Submenus

A `Dropdown` nested in a menu’s body renders as a parent item that opens a
submenu instead of being picked. Its trigger text, either `label` or the
first of two children, is the item’s content:

```tsx
import Dropdown from '@acusti/dropdown';

declare function applyFormat(format: string): void;

export default function FormatMenu() {
    return (
        <Dropdown onSubmitItem={({ value }) => applyFormat(value)}>
            Format
            <ul>
                <li data-ukt-value="bold">Bold</li>
                <li data-ukt-value="italic">Italic</li>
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

`onSubmitItem` fires for leaf items only, and the item’s `path` lists its
parent items from the top level down
(`[{ label: 'Align', value: 'Align' }]` for “Left” here), so equal values
in different submenus can be told apart. Submenus nest to any depth.

A parent item highlights as soon as the pointer or an arrow key reaches it
and opens its submenu after a short pause (200ms), so moving past parent
items doesn’t flash their submenus; → opens it at once. Moving the pointer
diagonally toward an open submenu keeps it open while the pointer crosses
other items on the way.

On a nested `Dropdown`, `label`, `onSubmitItem`, `onActiveItem`, `onOpen`,
`onClose`, `disabled`, `className` and `style` apply to its parent item and
submenu. The top-level-only props (`allowCreate`, `allowEmpty`,
`isOpenOnMount`, `isSearchable`, `keepOpenOnSubmit`, `name`, `openOnHover`,
`placeholder`, `tabIndex`, `value`, `onClick`, `onMouseDown` and
`onMouseUp`) are ignored there, with a console warning. The parent item is
an `<li>` inside a `<ul>`, `<ol>` or `<menu>` and a `<div>` elsewhere. The
dropdown checks the container after mounting, so for a body that isn’t a
list, pass `itemAs="div"` to skip the check and match server output.

You can also write the submenu markup yourself. The essential markup is:

```html
<li data-ukt-item>
    Align
    <ul data-ukt-submenu>
        <li data-ukt-value="left">Left</li>
        …
    </ul>
</li>
```

The `data-ukt-submenu` element must be inside its parent item, and the
parent item’s label is its text outside the submenu. The dropdown adds
`popover="manual"`, the roles and the `aria-*` attributes. Don’t set
`display` on `[data-ukt-submenu]`: it’s a popover, shown and hidden as its
parent item opens and closes.

### Menubar

`Menubar` joins sibling dropdowns into one menu bar. Write each member with
two children, so its title is the trigger’s content:

```tsx
import Dropdown, { Menubar } from '@acusti/dropdown';

declare function runCommand(command: string): void;

export default function AppMenu() {
    return (
        <Menubar>
            <Dropdown onSubmitItem={({ value }) => runCommand(value)}>
                File
                <ul>
                    <li data-ukt-value="new">New</li>
                    <li data-ukt-value="open">Open…</li>
                    <Dropdown label="Open Recent">
                        <ul>
                            <li data-ukt-value="project-a">project-a</li>
                            <li data-ukt-value="project-b">project-b</li>
                        </ul>
                    </Dropdown>
                </ul>
            </Dropdown>
            <Dropdown onSubmitItem={({ value }) => runCommand(value)}>
                Edit
                <ul>
                    <li data-ukt-value="undo">Undo</li>
                    <li data-ukt-value="redo">Redo</li>
                </ul>
            </Dropdown>
        </Menubar>
    );
}
```

The bar has `role="menubar"` and each trigger is a `menuitem`. The triggers
share one tab stop, which stays on the one you last focused, and ←/→ move
between them. At most one menu is open at a time. Opening one engages the
bar: until Escape, a click outside or a pick, hovering or focusing another
trigger opens its menu without a click. A `disabled` member is passed over.
Menubar triggers have no chevron, and the open menu’s trigger gets a tint
(see [Styling and color scheme](#styling-and-color-scheme)).

A searchable dropdown is a combobox, not a menu item, so it keeps its own
tab stop and the bar’s ←/→ pass over it. A combobox doesn’t belong in a
menubar, though; put a search field outside the `<Menubar>`.

### Keyboard

Keys act on the current level: the level of the deepest highlighted item.
Menus are vertical, so ↑/↓ move and →/← go into and out of submenus; a
menubar is horizontal, so ←/→ move and ↓ opens.

- **↑/↓**: Open a closed dropdown that has items, or move the highlight;
  with ⌥ or ⌘, jump to the first or last item.
- **Home/End**: Jump to the first or last item, unless a text input has
  focus.
- **→**: Open the highlighted parent item’s submenu and highlight its first
  item. In a menubar, on a leaf item, move to the next menu.
- **←**: Close the current submenu and return to its parent item. In a
  menubar, at a menu’s top level, move to the previous menu.
- **Enter**: Open the dropdown, or pick the highlighted item (or open its
  submenu).
- **Space**: The same as Enter, except in a text input trigger, where it
  types a space (and opens a closed dropdown).
- **Escape**: Close the whole dropdown, submenus included, and return focus
  to the trigger. This differs from the
  [APG menu pattern](https://www.w3.org/WAI/ARIA/apg/patterns/menubar/),
  which closes one level per press; ← already does that here.
- **Tab/Shift+Tab**: Close an open menu; Tab moves on past the dropdown and
  Shift+Tab returns to the trigger.
- **Letters and digits**: Highlight the best-matching item in the current
  level. Keys typed within 1.5 seconds of each other add up, and Backspace
  deletes the last one.

In a `hasItems={false}` body, Space and Enter go to the control that has
focus. While an IME is composing text in a trigger’s input, the dropdown
ignores the keys that the browser reports as part of the composition.

### Focus and ARIA

The dropdown fills in the ARIA it can work out and never replaces a value
you set. The trigger gets `aria-haspopup` (`menu`, `listbox` when
searchable, or `dialog` with `hasItems={false}`), `aria-expanded` and
`aria-controls`. The popup gets the matching role and is named by `label`,
or else by the trigger, through `aria-labelledby`. A text input can’t name
it that way, so pass `label` to a searchable dropdown or one with a text
input trigger to name its popup. When the body opens, items get
`role="menuitem"` (`option` in a listbox), and parent items get
`aria-haspopup="menu"` and `aria-expanded`. An item with a role of its own,
or a native button, link or input, keeps its role.

The highlighted item isn’t focused. It gets `data-ukt-active`, and the
element with focus points at it with `aria-activedescendant`. When the
trigger has a text input, that input keeps focus and the attribute;
otherwise opening with a click or a key moves focus to the popup. Items get
generated ids for this; ids you set are kept. Opening with `isOpenOnMount`
or `openOnHover` leaves focus where it is until the first key the menu
handles. Closing with focus inside the dropdown returns it to the trigger.

On open, the item matching `value` is highlighted and scrolled into view,
and in a listbox it gets `aria-selected="true"` unless you set
`aria-selected` on items yourself.

### Placement

The body is a `popover="manual"` element in the top layer, placed against
the trigger with CSS anchor positioning. In the top layer, a `transform`,
`filter` or `contain` on an ancestor can’t trap or clip it. Its outer shell
is `.uktdropdown-body`, and the padded, scrolling region inside it is
`.uktdropdown-content`, so don’t pad your own body element; set the
`--uktdd-body-pad-*` properties instead.

The body opens in its primary placement whenever it fits there at its
natural size, then tries two fallbacks in order. Only when it fits nowhere
does it take a fill placement: it sizes itself to the space below or above
the trigger and scrolls, without covering the trigger. These properties
control it:

| Property                               | Default                                 |
| -------------------------------------- | --------------------------------------- |
| `--uktdd-body-position-area`           | `block-end span-inline-end`             |
| `--uktdd-body-position-try-fallback-1` | `--uktdd-top-start`                     |
| `--uktdd-body-position-try-fallback-2` | `--uktdd-bottom-end`                    |
| `--uktdd-body-fill-fallbacks`          | `--uktdd-fill-bottom, --uktdd-fill-top` |
| `--uktdd-body-gap`                     | `0px` (trigger ↔ body)                  |

To change the direction, set the primary placement and both fallbacks
together (the column names are short for the properties above):

| Direction                      | `position-area`                 | `fallback-1`           | `fallback-2`           |
| ------------------------------ | ------------------------------- | ---------------------- | ---------------------- |
| Below, start-aligned (default) | `block-end span-inline-end`     | `--uktdd-top-start`    | `--uktdd-bottom-end`   |
| Below, end-aligned             | `block-end span-inline-start`   | `--uktdd-top-end`      | `--uktdd-bottom-start` |
| Above, start-aligned           | `block-start span-inline-end`   | `--uktdd-bottom-start` | `--uktdd-top-end`      |
| Above, end-aligned             | `block-start span-inline-start` | `--uktdd-bottom-end`   | `--uktdd-top-start`    |

The shipped `@position-try` names give the aligned edge: `--uktdd-top-end`
opens above, with the body’s inline-end edge flush with the trigger’s. For
an upward menu, also put the top fill first and turn the chevron:

```css
.toolbar-menu {
    --uktdd-body-position-area: block-start span-inline-start;
    --uktdd-body-position-try-fallback-1: --uktdd-bottom-end;
    --uktdd-body-position-try-fallback-2: --uktdd-top-start;
    --uktdd-body-fill-fallbacks: --uktdd-fill-top, --uktdd-fill-bottom;
    --uktdd-trigger-icon-rotate: 180deg;
}
```

The chevron’s rotation is static: it still points up when a fallback opens
the body below. See the [`DirectionRecipes` story][] for all four
directions.

[`DirectionRecipes` story]:
    https://uikit.acusti.ca/storybook/?path=/docs/uikit-controls-Dropdown--docs#direction-recipes

When a placement has only one useful fallback, set slot 2 to the shipped
no-op `--uktdd-noop`. To center a menu, use a `span-all` area, not
`center`: a `center` area is only as wide as the trigger, so a wider body
overflows it and never flips.

```css
.centered-menu {
    --uktdd-body-position-area: bottom span-all;
    --uktdd-body-position-try-fallback-1: --centered-menu-top;
    --uktdd-body-position-try-fallback-2: --uktdd-noop;
}

@position-try --centered-menu-top {
    position-area: top span-all;
}
```

The two fallback slots and two fills make four options after the primary,
which the spec guarantees every engine supports. In a fill,
`--uktdd-body-min-height` rejects a side shorter than it, but it’s capped
at half the viewport less the trigger, so one fill always fits. For a menu
too tall for either side, the opt-in `--uktdd-fill-cover` gives it the
whole viewport height; put it first in `--uktdd-body-fill-fallbacks`. It
covers the trigger (so a click there hits the body), applies only when the
body fits beside the trigger’s inline-start edge (compose
`--uktdd-fill-cover flip-inline` for end alignment), and makes six options,
one past what the spec guarantees. Don’t use it on a searchable dropdown.

`--uktdd-body-gap` is a symmetric `margin-block`, so it follows the body
when it flips. For other offsets, set `translate` on `.uktdropdown-body`,
but not on a dropdown with submenus: a `translate` makes the body their
containing block, which clips them.

The body is anchored to the trigger, or in a `Menubar` to a labelled menu’s
title. To anchor it to something else, name that element and point the body
at it. This lines the body up with the label. `anchor-scope` keeps each
dropdown with the class to its own label, and the child selectors leave a
dropdown nested in the body alone:

```css
.my-dropdown.uktdropdown {
    anchor-scope: all;
}

.my-dropdown > .uktdropdown-label {
    anchor-name: --my-field;
}

.my-dropdown > .uktdropdown-body {
    position-anchor: --my-field;
}
```

Submenus open beside their parent item, top-aligned, and flip to the other
side when they don’t fit. When they’re too tall to fit beside it, they fill
the viewport height on one side and scroll, rather than covering the parent
menu.

| Property                                | Default                                                  |
| --------------------------------------- | -------------------------------------------------------- |
| `--uktdd-submenu-position-area`         | `inline-end span-block-end`                              |
| `--uktdd-submenu-position-try-fallback` | `--uktdd-submenu-inline-start` (one slot, not a list)    |
| `--uktdd-submenu-fill-fallbacks`        | `--uktdd-submenu-fill, --uktdd-submenu-fill flip-inline` |
| `--uktdd-submenu-gap`                   | `0px` (parent item ↔ submenu, as `margin-inline`)        |

A submenu too wide for either side of its parent stays at its primary
placement and overflows; append `--uktdd-fill-bottom, --uktdd-fill-top` to
`--uktdd-submenu-fill-fallbacks` to let it cover the parent menu instead.
The colors, padding and sizes in the next section apply to submenus too.

### Styling and color scheme

These class names and attributes are public:

- `.uktdropdown`: the root, with `.is-open`, `.is-searchable` and
  `.is-disabled`.
- `.uktdropdown-trigger`: the generated trigger.
- `.uktdropdown-label` and `.uktdropdown-label-text`: the wrapper and text
  for `label`.
- `.uktdropdown-body`: the popover shell, with `.has-items` unless
  `hasItems={false}`; `.uktdropdown-content` is inside it.
- `.uktmenubar`: the `Menubar` root.
- `[data-ukt-active]`: the highlighted item at each open level.
  `[aria-expanded="true"]` marks open parent items and
  `[aria-selected="true"]` the selected option.

Set the custom properties on a class, through the `style` prop, on an
ancestor or on `:root`. Any other `--uktdd-*` name is internal.

| Property                                  | Default                                              |
| ----------------------------------------- | ---------------------------------------------------- |
| `--uktdd-color-scheme`                    | none (inherits the page’s `color-scheme`)            |
| `--uktdd-font-family`                     | none (inherits the surrounding font)                 |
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
| `--uktdd-trigger-color`                   | black or white, whichever contrasts with the fill    |
| `--uktdd-body-buffer`                     | `10px` (viewport inset for the max sizes)            |
| `--uktdd-body-min-height`                 | `30px`                                               |
| `--uktdd-body-max-height`                 | `calc(100dvh - var(--uktdd-body-buffer))`            |
| `--uktdd-body-min-width`                  | `min(50px, 100%)`                                    |
| `--uktdd-body-max-width`                  | `calc(100dvw - var(--uktdd-body-buffer))`            |
| `--uktdd-body-pad-block-start`            | `0.5em`                                              |
| `--uktdd-body-pad-block-end`              | `0.5em`                                              |
| `--uktdd-body-pad-inline-start`           | `0.6875em`                                           |
| `--uktdd-body-pad-inline-end`             | `0.6875em`                                           |
| `--uktdd-label-gap`                       | `0.625em` (`label` text ↔ trigger)                   |

The default colors are system colors, so the body suits the page’s color
scheme. To theme it, set `--uktdd-body-color` and `--uktdd-body-bg-color`
together: the selected tint, the border and the muted highlight on a parent
item whose submenu holds the highlight are mixed from that pair. The shadow
is a fixed black. The body inherits the page’s `color-scheme`; set
`--uktdd-color-scheme` to `light dark` to follow the user’s preference
instead. In a menubar, the open menu’s trigger gets an inset shadow in
`--uktdd-menubar-trigger-bg-color-active`, which is mixed from the
trigger’s own text color.

`--uktdd-trigger-bg-color` fills the generated trigger and
`--uktdd-trigger-color` sets its text color. Set them on the dropdown or an
ancestor, not on the trigger itself:

```tsx
import Dropdown from '@acusti/dropdown';

export default function ColorButton({ color }: { color: string }) {
    return (
        <Dropdown style={{ '--uktdd-trigger-bg-color': color }}>
            Color
            <ul>
                <li data-ukt-value="edit">Edit</li>
                <li data-ukt-value="reset">Reset</li>
            </ul>
        </Dropdown>
    );
}
```

With only the fill set, the text is black or white, whichever contrasts
more with it. That ignores transparency, so set the text color along with a
translucent fill, and leave the fill unset rather than `transparent`. While
either property is set, it beats element styles and resets, but your own
unlayered rule for `.uktdropdown-trigger` still wins; a search field’s
placeholder takes a fainter version of the text color, and a disabled
trigger is dimmed. A custom trigger gets the colors if it has the
`uktdropdown-trigger` class. A dropdown nested in another’s body doesn’t
inherit them, so set them on the nested dropdown.

In forced colors mode, the selected item gets an outline as well as its
tint.

### Chevron

The generated button trigger ends with a chevron, drawn by its `::after` in
the trigger’s text color. A searchable trigger, a menubar trigger and a
custom trigger without the `uktdropdown-trigger` class have none. The
trigger is `white-space: nowrap`, like a `<select>`, so the chevron stays
on the label’s line.

| Property                      | Default                          |
| ----------------------------- | -------------------------------- |
| `--uktdd-trigger-icon`        | the built-in chevron (or `none`) |
| `--uktdd-trigger-icon-size`   | `0.7em` (the chevron’s width)    |
| `--uktdd-trigger-icon-stroke` | 2/17 of the size                 |
| `--uktdd-trigger-icon-gap`    | `0.5em` (trigger text ↔ chevron) |
| `--uktdd-trigger-icon-rotate` | `0deg`                           |

The stroke applies where `clip-path: shape()` is supported; elsewhere the
chevron is an SVG mask at the default stroke. In a flex trigger, the icon
gap adds to the trigger’s `gap`, so set one of them to `0`.

To use your own icon, set `--uktdd-trigger-icon` to an SVG `url()` or a
gradient. It’s used as a mask, so it takes the trigger’s color. Crop its
`viewBox` to the icon and keep it square. A relative `url()` resolves
against the page, not your stylesheet, so use a root-relative, absolute or
`data:` URL:

```css
.uktdropdown-trigger {
    --uktdd-trigger-icon: url('/icons/my-chevron.svg');
}
```

The [`TriggerChevron` story][] shows custom icons and sizes.

[`TriggerChevron` story]:
    https://uikit.acusti.ca/storybook/?path=/docs/uikit-controls-Dropdown--docs#trigger-chevron

The default rules are wrapped in `:where()`, so any class selector
overrides them, like this one, which puts the chevron at the inline end of
a full-width trigger (add `white-space: normal` to let a long label wrap):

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

To remove the chevron, set `--uktdd-trigger-icon: none` on a class or
through `style`. Where container style queries aren’t supported, the
chevron is then hidden but keeps its space; `all: revert` on the trigger’s
`::after` removes it everywhere.

Parent items in a menu get their own chevron, also an `::after`. Its rule
is
`.uktdropdown-body :is([data-ukt-item], [data-ukt-value])[aria-haspopup="menu"]::after`,
so overriding it takes a more specific selector, such as one that starts
with your dropdown’s class:

```css
.my-menu
    .uktdropdown-body
    :is([data-ukt-item], [data-ukt-value])[aria-haspopup='menu']::after {
    content: none;
}
```

## API Reference

### Dropdown

```ts
export default function Dropdown(props: Props): JSX.Element;

export type Props = {
    allowCreate?: boolean;
    allowEmpty?: boolean;
    children: ChildrenTuple | ReactElement;
    className?: string;
    disabled?: boolean;
    hasItems?: boolean;
    isOpenOnMount?: boolean;
    isSearchable?: boolean;
    itemAs?: 'div' | 'li';
    keepOpenOnSubmit?: boolean;
    label?: ReactNode;
    name?: string;
    onActiveItem?: (payload: Item) => void;
    onClick?: (event: ReactMouseEvent<HTMLElement>) => unknown;
    onClose?: () => unknown;
    onMouseDown?: (event: ReactMouseEvent<HTMLElement>) => unknown;
    onMouseUp?: (event: ReactMouseEvent<HTMLElement>) => unknown;
    onOpen?: () => unknown;
    onSubmitItem?: (payload: Item) => void;
    openOnHover?: boolean;
    placeholder?: string;
    style?: StyleWithCustomProperties;
    tabIndex?: number;
    value?: ItemValue | string;
};

type ChildrenTuple =
    | [ReactNode, ReactNode]
    | readonly [ReactNode, ReactNode];
```

The dist `.d.ts` has the full JSDoc for each prop.

- `allowCreate`: let a text input submit text that matches no item. Default
  `false`. See [Searchable and allowCreate](#searchable-and-allowcreate).
- `allowEmpty`: let a text input with no text and nothing highlighted
  submit an empty value. Without a text input, submitting with nothing
  highlighted does nothing. Default `true`.
- `children`: the body, or the trigger and the body. See
  [Triggers](#triggers).
- `className`: added to the root element (a submenu’s item element).
- `disabled`: stop the dropdown from opening by pointer, keyboard, hover,
  typing or menubar navigation. The generated trigger gets `disabled`, a
  custom one `aria-disabled`. An open dropdown still closes.
- `hasItems`: whether the body is a list of items. Default `true`, and not
  inferred. See [Popover forms](#popover-forms).
- `isOpenOnMount`: render open on mount. Sets only the initial state.
- `isSearchable`: render the trigger as a combobox text input that
  highlights the best match. Default `false`.
- `itemAs`: a submenu’s item element, `'li'` or `'div'`. Ignored, with a
  warning, outside a submenu. See [Submenus](#submenus).
- `keepOpenOnSubmit`: stay open after a submit. Default `!hasItems`.
- `label`: rendered in a `<label>` beside the trigger, naming the trigger
  and the popup. On a submenu, the parent item’s content unless there are
  two children.
- `name`, `placeholder`, `tabIndex`: passed to the generated search input.
- `onActiveItem`: called when a key press, the pointer or typing moves the
  highlight to an item, with the same payload as `onSubmitItem`. Not called
  when opening highlights the `value` item or when the highlight is
  cleared.
- `onClick`, `onMouseDown`, `onMouseUp`: handlers on the root element.
- `onClose`, `onOpen`: called after the dropdown (or a submenu) closes or
  opens.
- `onSubmitItem`: called when a leaf item is picked by click, Enter or
  Space, or when a text input submits with `allowCreate` or `allowEmpty`.
  For a press released on an item, `event` is that `mouseup`.
- `openOnHover`: also open when the pointer enters the trigger, and close
  shortly after it leaves both the trigger and the body.
- `style`: inline styles on the root element (a submenu’s item element),
  including `--uktdd-*` properties.
- `value`: the current value, as a `data-ukt-value` string or an
  `ItemValue`. Highlights the matching top-level item on open, skips
  `onSubmitItem` when that item is picked again, and sets a searchable
  input’s initial text.

### Menubar

```ts
function Menubar(props: MenubarProps): JSX.Element;

type MenubarProps = {
    children: ReactNode;
    className?: string;
    style?: StyleWithCustomProperties;
};
```

A named export. It renders a `<div class="uktmenubar" role="menubar">`
around `children`: `Dropdown`s and any other controls. `className` is added
to that `<div>` and `style` is applied to it. See [Menubar](#menubar).

### Types

```ts
type Item = {
    element: HTMLElement | null;
    event: Event | SyntheticEvent<HTMLElement>;
    label: string;
    path: Array<ItemValue>;
    value: string;
};

type ItemValue = { label: string; value: string };

type DropdownProps = Props;

type StyleWithCustomProperties = CSSProperties &
    Record<`--${string}`, number | string | undefined>;
```

These are named type exports, as are `Props` and `MenubarProps`.

- `Item`: the payload of `onSubmitItem` and `onActiveItem`. `element` is
  `null` when the value came from a text input. `label` is the item’s
  visible text (or the input’s), `value` its `data-ukt-value` or else its
  label, and `path` its parent items from the top level down (empty at the
  top level).
- `ItemValue`: a `{ label, value }` pair, for a `value` prop whose label
  differs from its value.
- `DropdownProps`: `Props` under the name that pairs with `MenubarProps`.
- `StyleWithCustomProperties`: the type of both components’ `style` prop.

## Caveats

- The body and submenus are shown with the
  [Popover API](https://developer.mozilla.org/en-US/docs/Web/API/Popover_API)
  and placed with
  [CSS anchor positioning](https://developer.mozilla.org/en-US/docs/Web/CSS/anchor-name)
  (`anchor-name`, `position-area`, `@position-try`). Browsers without them
  aren’t supported.
- The trigger colors and `--uktdd-trigger-icon: none` use
  [container style queries](https://developer.mozilla.org/en-US/docs/Web/CSS/@container#container_style_queries);
  without them, the trigger keeps its own colors and a hidden chevron keeps
  its space. The default text color for a fill uses
  [`contrast-color()`](https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/contrast-color);
  without it, set `--uktdd-trigger-color` yourself.
- The styles ship in a `<style>` element that React hoists into the
  document head, so there’s no CSS file to import.
- The body is rendered only while the dropdown is open, so its items aren’t
  in the DOM while it’s closed.
