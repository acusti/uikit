# @acusti/dropdown

## 1.8.0

### Minor Changes

- aaaea2e: A dropdown’s body now stays with its trigger, even if the page’s
  CSS resets the trigger, e.g. with `button { all: unset }`. To anchor the
  body to something else, set `position-anchor` on `.uktdropdown-body`
  instead (see Placement in the README).

    Note: this means that existing `anchor-name` rules set on the trigger
    may no longer apply. Instead of setting `anchor-name` on the trigger,
    set `position-anchor` on `.uktdropdown-body`.

## 1.7.0

### Minor Changes

- e7a9229: After you pick an item in a searchable dropdown, with the
  keyboard or the mouse, the focus stays in its input with the picked label
  selected, so Tab and Shift+Tab continue from the field, and ↑/↓ or Enter
  reopen the list. A pick by touch or stylus leaves the input unfocused, so
  an on-screen keyboard stays down. Typing into the closed input, Space
  included, reopens the list at the match for the text typed. The same
  applies to a custom trigger that holds a text input.

    Typing now reaches the dropdown through an `onChange` on its root
    element, so if a custom trigger’s input calls `event.stopPropagation()`
    in its `onChange`, typing no longer opens the list or highlights the
    match.

- b46b15b: Move focus into an open menu, which now carries
  `aria-activedescendant`

    A dropdown whose trigger has no text input (the generated button, a
    custom trigger without one, or a `Menubar` item) now moves focus into
    its popup when a click or a key opens it, as in the APG menu button
    example that uses `aria-activedescendant`. The popup gets
    `tabindex="-1"` and carries `aria-activedescendant` pointing at the
    highlighted item, so axe no longer reports `aria-allowed-attr` on the
    trigger.

    Closing the menu with focus in it (Escape, selecting an item, Tab)
    returns focus to the trigger. Tab from the popup moves on past the
    dropdown, and Shift+Tab stays on the trigger. Opening with
    `isOpenOnMount` or `openOnHover` leaves focus where it is until the
    first key the menu handles, which brings focus in from the trigger. A
    `Menubar` moves focus into the menu it switches to only when focus is
    already in the bar. Searchable dropdowns, a custom trigger with a text
    input, and `hasItems={false}` dropdowns are unchanged.

    What to look out for:

    - `document.activeElement` is now the popup (`role="menu"`) while the
      menu is open, not the trigger. Keys fired at the trigger still work,
      but a test that asserts focus on the trigger after opening has to
      check the popup.
    - `aria-activedescendant` is now on the popup, not the trigger, so code
      that reads it from the trigger has to read it from the popup.
    - The dropdown now calls `preventDefault()` on the `mousedown` of a
      press on the trigger that opens the menu, so the browser doesn’t move
      focus back onto the trigger.

## 1.6.0

### Minor Changes

- 8185ac2: Adds two custom properties for the dropdown trigger’s colors:
  `--uktdd-trigger-bg-color` for its background, and
  `--uktdd-trigger-color` for its text. If you only set the background
  color, the text will be black or white, depending on which contrasts more
  with the background (via `contrast-color()`).

    If neither is set, nothing changes. Note that they use container style
    queries (Baseline 2026). A dropdown nested in another’s body doesn’t
    inherit them, and a custom trigger gets the colors if it has the
    `uktdropdown-trigger` class.

## 1.5.1

### Patch Changes

- ec23c86: The rules that make the trigger the body’s anchor (and, with a
  label, move the anchor from the label to the trigger) now have zero
  specificity, so an `anchor-name` rule of your own on the trigger or the
  label wins over them. Which element anchors the body is unchanged.

## 1.5.0

### Minor Changes

- fe96a6c: Submit an item pressed with the mouse from the click that ends
  the press

    A popover with `popover="auto"` that `onSubmitItem` shows now stays
    open in browsers that run popover light dismiss on `click` (e.g. Chrome
    158). That includes a popover opened by an item’s own `popovertarget`
    button when the press lands beside the button. Without this change, the
    popover closes as soon as it opens, because the dropdown submits during
    the `mouseup` and the click that follows dismisses it.

    A press released on an item now submits from the click that ends the
    press. When no click follows, it submits a task after the `mouseup`.
    Keyboard submits are unchanged.

    What to look out for:

    - `onSubmitItem` runs after the `mouseup` has finished dispatching, so
      calling `preventDefault()` or `stopPropagation()` on the payload’s
      `event` has no effect, and its `currentTarget` is `null`.
    - A test that fires `mouseUp` on an item without a `click` now sees the
      submit a task later. Fire the `click` too (as a browser does, and as
      `@testing-library/user-event` does) to keep it synchronous, or wait
      for it.

### Patch Changes

- 74882c2: Fix a press that starts off but ends on a button in an item

    A press released on a button item, or on an item’s one button, now
    clicks that button even when the press began somewhere else (on the
    trigger, another item, or the item’s padding).

- d7253ae: Align a labelled dropdown’s body with the trigger, not the label

    The body now starts at the trigger’s edge, as it does without a label,
    and centers on the trigger when it fills the space above or below. If
    you offset a labelled dropdown’s body to line it up with its trigger,
    remove the offset. In a `Menubar`, a labelled menu still opens under
    its title.

- d28d993: Fix a right or middle press opening a dropdown or choosing an
  item

    A right or middle press on a dropdown’s trigger no longer opens it (a
    right press opens only the page’s context menu), a right or middle
    press released on an item no longer submits it, and a right or middle
    press on an open dropdown’s trigger leaves it open. The `onMouseDown`
    and `onMouseUp` props are still called for every button.

## 1.4.0

### Minor Changes

- c0eb2db: Use the page’s font in dropdowns by default

    Dropdowns, their triggers and the menu bar now inherit the font of the
    page around them, where they used to set the system UI font stack. If
    your app sets its font on `html` or `body`, dropdowns now match it
    without any configuration. If your page sets no font of its own,
    dropdowns now use the browser’s default font, like the rest of the
    page. To give dropdowns a font of their own (such as the previous
    system stack), set `--uktdd-font-family` on `:root`, an ancestor, or a
    dropdown’s class:

    ```css
    :root {
        --uktdd-font-family: system-ui, sans-serif;
    }
    ```

### Patch Changes

- 09cb6c3: Apply `--uktdd-*` tokens set on `html` or `:root` in any order

    The dropdown’s default tokens now have zero specificity, so a value you
    set on `html` or `:root` always applies. Before, a value on `html`
    always lost to the package’s defaults, and one on `:root` lost whenever
    your stylesheet came before the package’s.

## 1.3.1

### Patch Changes

- 23020f8: Let your own font rules win over the dropdown’s font

    The dropdown’s font (`--uktdd-font-family`) now applies at zero
    specificity to the wrapper, the trigger and the menu bar, so your own
    unlayered font rules, such as one on `button`, now win over it. If you
    set a font on buttons globally, your triggers now use it; to keep the
    dropdown’s font on them, add
    `.uktdropdown-trigger { font-family: var(--uktdd-font-family); }`.

## 1.3.0

### Minor Changes

- 9e473ed: Add a chevron to the generated trigger button

    A dropdown whose trigger is the generated button now shows a down
    chevron after the button’s text, painted in the trigger’s text color.
    Searchable and `Menubar` triggers don’t get one, nor does a custom
    trigger unless it uses the `uktdropdown-trigger` class. Style it with
    `--uktdd-trigger-icon-size`, `--uktdd-trigger-icon-stroke`,
    `--uktdd-trigger-icon-gap`, and `--uktdd-trigger-icon-rotate` (set it
    to `180deg` on a dropdown that opens upward). The stroke applies to the
    built-in chevron only, and only in browsers that support `shape()`.

    To use your own icon instead, set `--uktdd-trigger-icon` to an SVG
    `url()` or a gradient, used as a mask. To have no icon, set it to
    `none`. If your triggers already show an open indicator, you’ll now see
    the built-in chevron next to it (or in its place, if yours is drawn on
    `::after`), so move your icon into `--uktdd-trigger-icon` or set it to
    `none`.

    The trigger is now `white-space: nowrap`, like a native `<select>`, so
    the chevron stays beside the label. A trigger with a fixed width needs
    room for it (about 1.2em at the default size and gap); a label that no
    longer fits overflows instead of wrapping. To let a long label wrap
    with the chevron in its own column, see the README’s flex recipe.

### Patch Changes

- 1b7a375: Fix a double press of Enter or Space submitting a dropdown item
  twice

    A dropdown that closes on submit now ignores any other submit in the
    90ms before it closes, so two quick presses of Enter or Space on the
    active item call `onSubmitItem` once and click the item’s button or
    link once. A form in a `hasItems={false}` body still gets every
    `submit` event, and a dropdown with `keepOpenOnSubmit` still submits on
    every press.

- b1738dc: Keep an `openOnHover` Dropdown closed when `<Activity>` hides it

    A Dropdown that `<Activity mode="hidden">` hides within 150ms of the
    pointer leaving it now stays closed when it’s shown again (previously
    it came back open). Its `onClose` is called when it’s shown again, not
    when it’s hidden, because Activity pauses effects while its content is
    hidden.

## 1.2.1

### Patch Changes

- a30d70d: Fix a dropdown’s delayed close running after it unmounts

    A Dropdown that unmounts within 90ms of an item being submitted no
    longer runs its delayed close afterward. In a test run, that close
    could land after the test environment was torn down and fail the run
    with an uncaught `ReferenceError: window is not defined`, even when
    every test passed.

## 1.2.0

### Minor Changes

- 1ee1197: Highlight the item that contains the typed text

    `@acusti/dropdown` now requires `@acusti/matchmaking` 0.11. Typing in
    an open dropdown highlights an item that contains the typed text
    (`Tokyo Japan` for `japan`) over one that only starts like it
    (`Jakarta`).

## 1.1.1

### Patch Changes

- a555d11: Fix a dropdown acting on the keys of an IME composition

    A dropdown now ignores the keys an IME takes while text is being
    composed, so that the Enter that commits a composition doesn’t also
    submit the dropdown, the arrow keys don’t move the dropdown highlight,
    and Escape doesn’t close it.

- 9473044: Fix the keyboard in a dropdown inside a frame with its own
  document

    `@acusti/dropdown` now requires `@acusti/use-keyboard-events` 0.13.1.
    In Chrome, a dropdown rendered into a same-origin frame that had loaded
    a document of its own (a `srcdoc`, for example) ignored the keyboard if
    a component using the hook had mounted while the frame was still blank.

- 0a30104: Fix Enter in a text field trigger of a `hasItems={false}`
  dropdown

    Enter pressed in a textarea or an editable element that is the trigger
    of an open `hasItems={false}` dropdown now adds a line break there,
    where the dropdown used to take the key. In a single-line input
    trigger, an Enter that a handler has prevented is no longer a submit,
    so it doesn’t close a `keepOpenOnSubmit={false}` dropdown.

## 1.1.0

### Minor Changes

- 83098e3: Close a `hasItems={false}` dropdown on submit with
  `keepOpenOnSubmit={false}`

    With `keepOpenOnSubmit={false}`, a `hasItems={false}` dropdown now
    closes when a form in its body is submitted, by Enter in one of its
    inputs or by its submit button, and stays open while the form’s own
    validation blocks the submit. Enter in a single-line input that no form
    owns closes it too. Space, and Enter anywhere else in the body, no
    longer close it. When a submit closes it while focus is in its body,
    focus returns to the trigger.

- e382bae: Close a `hasItems={false}` dropdown with Enter or Space on its
  trigger

    Enter and Space pressed on the open trigger of a `hasItems={false}`
    dropdown now close it, as a click on the trigger does. They used to
    leave it open unless `keepOpenOnSubmit` was false. Space still goes to
    a text field or a checkbox in the trigger, and an editable element used
    as a trigger now gets it too.

### Patch Changes

- d140020: Fix a held Enter or Space acting on a dropdown again and again

    A dropdown now opens, closes, and submits on the press of Enter or
    Space, and ignores the repeats that follow while the key is held.
    Holding either key on a menu’s trigger used to open and close the menu
    over and over, and holding Enter on a highlighted item submitted it
    once per repeat.

- 89eb131: Fix Space and Enter around an open `hasItems={false}` dropdown

    Space and Enter pressed in the body of an open `hasItems={false}`
    dropdown now go to the control that has focus, where the dropdown used
    to take them: a text field gets its space (and a textarea its line
    break), a checkbox is toggled, and a button is pressed. The same goes
    for a control outside the dropdown that keeps focus while it’s open, as
    when it opened on hover.

## 1.0.0

### Major Changes

- baed1c5: Rename the root’s `disabled` state class to `is-disabled`

    The root element’s other state classes are `is-open` and
    `is-searchable` (and the body’s `has-items`), but the disabled state
    was a bare `disabled` class — the one class in the set that a
    consumer’s global stylesheet is likely to define already. It now
    follows the same convention.

    **Migration:** replace `.uktdropdown.disabled` with
    `.uktdropdown.is-disabled` in any selector that targets it.

- 12e8d58: Name the padding tokens for logical sides, and space the label
  with a gap

    The placement tokens went logical in 1.0.0-alpha.4 so recipes stay
    correct in RTL, but the content region’s padding was still four
    physical-side tokens, and the label’s spacing was a `padding-right`
    that landed on the wrong side of the label text in RTL.

    - `--uktdd-body-pad-top`, `-right`, `-bottom`, `-left` are now
      `--uktdd-body-pad-block-start`, `-inline-end`, `-block-end`,
      `-inline-start`, applied with `padding-block`/`padding-inline`
    - `--uktdd-label-pad-right` is now `--uktdd-label-gap`, applied as the
      `gap` of the flex `.uktdropdown-label` rather than as padding on
      `.uktdropdown-label-text`

    The defaults are unchanged, so a dropdown that sets none of these
    renders identically.

    **Migration:** rename any of the five tokens you set. In a horizontal
    LTR page, `--uktdd-body-pad-top` and `-bottom` become
    `--uktdd-body-pad-block-start` and `-block-end`,
    `--uktdd-body-pad-left` and `-right` become
    `--uktdd-body-pad-inline-start` and `-inline-end`, and
    `--uktdd-label-pad-right` becomes `--uktdd-label-gap`. A rule that
    padded `.uktdropdown-label-text` directly should set
    `--uktdd-label-gap` (or `gap` on `.uktdropdown-label`) instead.

- 82fab6f: Render a nested Dropdown’s item element as a `<div>` outside a
  list

    A nested (submenu) `Dropdown` always rendered its item element as an
    `<li>`, which is invalid HTML in a body built from
    `<div data-ukt-item>` items rather than a `<ul>`. The item element is
    now an `<li>` when its container is a `<ul>`, `<ol>`, or `<menu>` and a
    `<div>` anywhere else, so once mounted it is valid HTML in either. The
    container isn’t knowable until the item is in the DOM, so it mounts as
    an `<li>` and switches before paint when the container turns out not to
    be a list; a nested Dropdown inside a list renders exactly as before.
    Server output still carries the `<li>`; pass `itemAs` when it must be
    valid too.

    A nested Dropdown now also fills in its own ARIA (its `menuitem` role
    and disclosure attributes, and its submenu’s) when it registers with
    the root, rather than relying only on the once-per-open pass — so one
    rendered into an already-open body gets its own roles too (that pass
    still doesn’t reach anything else added late, a list wrapper around it
    included). A `<menu>` wrapper around items is now neutralized with
    `role="presentation"` like `<ul>`/`<ol>`, so it no longer sits between
    the menu and its items in the accessibility tree.

    **Migration:** a nested Dropdown whose container isn’t a list now
    renders a `<div>` item element instead of an `<li>`. Selectors or test
    queries that assumed `li` for that case (`li[data-ukt-item]`,
    `getByRole('listitem')`) should target `[data-ukt-item]` instead.
    Inside a `<ul>`, `<ol>`, or `<menu>` nothing changes.

- 990152e: Simplifies dropdown’s state management by using `useEffectEvent`
  for the `onOpen` and `onClose` callbacks, which means it now requires
  `react` and `react-dom` 19.2 or later.

### Minor Changes

- 1d3c6ca: Add an `itemAs` prop to name a nested Dropdown’s item element

    A nested (submenu) Dropdown picks `<li>` or `<div>` for its item
    element by checking its container once it’s in the DOM, and remounts as
    a `<div>` when the container isn’t a list. `itemAs="div"` (or
    `itemAs="li"`) names the element up front and skips that check, so the
    item mounts once and server output matches the client — for submenu
    bodies with mount effects of their own, or SSR-sensitive pages.
    Detection stays the default; `itemAs` is nested-only and warns anywhere
    else (a top-level Dropdown, or a nested `hasItems={false}` one).

- 45d5287: Export `DropdownProps` and `StyleWithCustomProperties`, and let
  `Menubar`’s style prop take custom properties

    `Props` is now also exported as `DropdownProps`, the name that pairs
    with `MenubarProps` (the existing `Props` export is unchanged). The
    `style` prop’s type — `React.CSSProperties` extended to accept the
    `--uktdd-*` custom properties — is exported as
    `StyleWithCustomProperties` and is now the type of `Menubar`’s `style`
    prop too, which previously rejected them.

### Patch Changes

- 8cf1ed1: Submit the first item clicked after a dropdown opens without a
  press

    If a dropdown first opened from the keyboard, or by focusing a
    searchable dropdown’s input, before any click elsewhere on the page,
    the first click on an item did nothing: the dropdown took its mouseup
    for the end of the press that opened the menu, though no press had. It
    now submits the item.

- e938199: Warn that a nested Dropdown ignores `onClick`, `onMouseDown`,
  and `onMouseUp`

    A nested (submenu) Dropdown renders a parent item rather than a root
    element, so the three root-element event props had nowhere to go and
    were dropped silently. They now join the props a nested Dropdown warns
    about ignoring, and their docs say so.

    These ignored-prop warnings (including the one for `itemAs` outside a
    submenu) are advisory, so they now go to `console.warn` rather than
    `console.error`, as does the message for more than two children (logged
    once per mount rather than on every render). Rendering a Dropdown with
    no children still throws.

- df0a27e: Call `onOpen` and `onClose` only when the dropdown opens or
  closes

    When re-shown by `<Activity>` (or re-run by StrictMode in development),
    a dropdown that mounted closed called `onClose`, and one mounted open
    with `isOpenOnMount` called `onOpen` again. Both callbacks now fire
    only on a real open or close.

- 8fe2cf6: Stop an earlier open’s press timer from closing a later open

    When the press that opened a dropdown ended before its release (by
    dragging, as in a press-drag-release pick, or by Escape), that press’s
    one-second timer kept running. If the trigger was clicked again about a
    second after that press began, the timer could go off while the mouse
    button was held down, so the menu opened and then closed again on
    release. The timer now ends whenever the press does, including when the
    dropdown closes.

- 0ef57f6: Reopen a dropdown pressed or hovered as a delayed close lands

    For a moment after a delayed close (the short delay after an item pick,
    or an `openOnHover` close), the dropdown still counted itself as open,
    because the open state its handlers read lagged a task behind the page.
    A press on the trigger, or the pointer returning to an `openOnHover`
    trigger, landing in that moment didn’t reopen it. It now does.

## 1.0.0-rc.3

### Patch Changes

- c4d3d6a: Halve the renders a Menubar does as its menus open and close

## 1.0.0-rc.2

### Patch Changes

- 0e69aaf: Keep the menubar’s ←/→ out of a searchable member’s input

    A `Menubar` member whose popup is a menu joins the bar’s roving
    tabindex; a searchable member is a `combobox` instead, and the role,
    tab stop, and `menuitem` semantics all already exempted it. The bar’s
    own ←/→ handler didn’t: it matched any member containing the event
    target and skipped only disabled ones, so pressing ← or → in a
    searchable member’s search input was consumed by the bar and moved
    focus to the next menu trigger instead of moving the caret. Roving in
    the other direction landed on the combobox that never participates in
    the bar.

    ←/→ now stand down while a text input has focus — a searchable member’s
    own input, or one inside a custom trigger — matching the rule the
    members’ own key handling already followed, and the bar’s navigation
    passes over any member that isn’t a menu item.

## 1.0.0-rc.1

### Patch Changes

- f329612: Rebuild with a new React Compiler toolchain

    The published build now runs through a different React Compiler
    toolchain internally. Output is verified equivalent to the previous
    build: React Compiler memoization is unchanged, with zero compiler
    bailouts. No API or behavior changes.

- Updated dependencies [f329612]
    - @acusti/use-keyboard-events@0.13.0

## 1.0.0-rc.0

### Patch Changes

- 9fc5334: Give the selected item a forced-colors outline

    The persistent tint on `props.value`’s matching item is a 6%
    `color-mix()`, subtle by design. Under `forced-colors` mode (Windows
    High Contrast) that mix still computes, but leaves next to nothing to
    distinguish it from the surface, so the one visual cue for which item
    is selected disappears. The item now also gets an inset outline in
    `currentColor`, scoped to `@media (forced-colors: active)` so normal
    rendering is unchanged.

## 1.0.0-beta.2

### Minor Changes

- c50a281: Expose the active item to screen readers with
  aria-activedescendant

    The trigger now points at the highlighted item, kept in sync as the
    highlight moves and cleared when the dropdown closes. Focus stays on
    the trigger while a dropdown is open, so without this, arrowing through
    a menu was silent to assistive tech.

    Items need ids to be pointed at, and get generated ones derived from
    the body’s id plus their index path. Treat them as internal: they are
    re-derived whenever an item becomes active, so filtering or reordering
    an open body reassigns them. Ids you set yourself are never touched.

- 41a63e6: Declare the searchable trigger a combobox

    A searchable dropdown’s trigger now declares `role="combobox"` and
    `aria-autocomplete="list"`. Without the role it was exposed as a
    `textbox`, which doesn’t support the `aria-expanded` it was already
    carrying, so the open/closed state never reached assistive tech. A
    custom trigger gets the same treatment when it _is_ a single-line text
    input; a wrapper around one is left alone. A trigger that stays a
    `textbox` — a `<textarea>`, or a text input in a non-searchable
    dropdown — no longer carries `aria-expanded`, which `textbox` doesn’t
    support either; give it a `role` to get it back.

    **Upgrading:** this changes the trigger’s exposed role, so anything
    selecting it by role needs `combobox` for searchable dropdowns —
    `getByRole('textbox')` in tests, `[role]` selectors in CSS or queries.
    The role of a non-searchable trigger is unchanged.

- 1fe2837: Implement the documented Home/End keys

    The keyboard docs listed Home and End as “jump to first/last item in
    the current level”, but the key handler had no branch for either, so
    both were no-ops — the only way to reach a level’s ends was ⌥/⌘ + ↑/↓.
    Home and End now jump to the same targets those modifiers do, operating
    on the current level (the level of the deepest highlighted item) like
    every other navigation key, and reporting the item they land on to
    `props.onActiveItem`.

    Like ←/→, they stand down while a text input has focus — a searchable
    dropdown’s own input, or one inside a custom trigger — where Home/End
    are caret movement rather than menu navigation. The ⌥/⌘ + ↑/↓ shortcut,
    which was never documented, is now listed alongside them.

- 18bf9c3: Give Menubar real menubar semantics

    Each member’s trigger now takes `role="menuitem"`, and the wrapper
    elements between it and the bar are neutralized with `role="none"`.
    Previously the bar owned only generic elements, so it was reported as a
    menubar with no menu items at all. Its menu items also share a single
    tab stop now (a roving tabindex that follows the last-focused trigger),
    where every trigger used to be its own tab stop.

    A searchable member keeps its `combobox` semantics and stays out of the
    roving set. Note that a combobox isn’t valid menubar content in the
    first place — put a search field outside the `Menubar`.

    **Upgrading:** this changes the triggers’ exposed role, so anything
    selecting a menubar member’s trigger by role needs `menuitem` rather
    than `button`. Standalone dropdowns outside a `Menubar` are unaffected.

- 83acc70: Give the popup body an accessible name

    The open body now takes `aria-labelledby` pointing at whatever names
    the trigger — `props.label` if you pass one, otherwise the trigger
    element. Previously it carried a `role` but no name, so
    `hasItems={false}` rendered an unnamed `dialog`.

    Two shapes stay unnamed, because the trigger has no name to lend: a
    text input trigger (`aria-labelledby` resolves one to its value) and an
    empty generated trigger (single-child syntax with no `props.label`).
    Pass `props.label` to name either.

### Patch Changes

- 5ddd59c: Stop a disabled dropdown from opening

    `props.disabled` was enforced only by `.uktdropdown.disabled`'s
    `pointer-events: none`, which stops the mouse and nothing else — a
    disabled dropdown still opened from the keyboard, from typing in a
    custom trigger's text input, and via `Menubar` navigation. Every path
    that opens a dropdown now checks it, and a disabled `Menubar` member is
    skipped rather than landed on. A dropdown disabled while already open
    still closes normally.

- fb483ea: Widen the text input selector to match use-keyboard-events

    The selector that finds a custom trigger’s value-source input excluded
    only `radio`, `checkbox`, and `range`, so a `submit`, `button`, `file`,
    or other non-text input in a trigger was adopted as the dropdown’s
    value source. It is now derived from `NON_TEXT_INPUT_TYPES`, the same
    list `isEventTargetUsingKeyEvent` uses, so the two agree.

- Updated dependencies [fb483ea]
    - @acusti/use-keyboard-events@0.12.0

## 1.0.0-beta.1

### Patch Changes

- 83ffdff: Derive the body’s layered tints from its own themed colors
  instead of from the system colors directly, so overriding the surface
  carries them with it. `--uktdd-body-bg-color-selected` and
  `--uktdd-body-border-color` now `color-mix()` against `currentColor`
  rather than `CanvasText`, and `--uktdd-body-bg-color-path` — which has to
  mix the body’s foreground into its background, and so can’t use
  `currentColor` for both halves — moves its default out of `:root` and
  onto the `[data-ukt-active]` path rule as a `var()` fallback. A `var()`
  inside a custom property is substituted where that property is declared,
  so the previous `:root` defaults resolved against the ambient color
  scheme before a consumer’s override on the body could reach them: a
  dropdown themed with `--uktdd-body-color` and `--uktdd-body-bg-color`
  alone still got a light-mode hairline, selected tint, and path step,
  which on a dark-surfaced menu meant a black border it couldn’t show and a
  near-white path step. All three remain plain custom properties that
  override the derived default when set directly, and all three compute to
  their previous values while `--uktdd-body-color` and
  `--uktdd-body-bg-color` are at their defaults, so a dropdown that themes
  nothing renders identically.

## 1.0.0-beta.0

### Patch Changes

- 870ceb8: Make the default colors work equally well in light and dark
  mode. The `--uktdd-body-bg-color`, `--uktdd-body-bg-color-hover`,
  `--uktdd-body-color-hover`, `--uktdd-body-bg-color-selected`, and
  `--uktdd-body-bg-color-path` now derive from CSS system colors (`Canvas`,
  `CanvasText`, `Highlight`, `HighlightText`) and `color-mix()` blends
  against `CanvasText`, instead of fixed light-mode values like `#fff`. The
  body’s and submenu’s previously untokenized `box-shadow` declarations are
  now exposed as `--uktdd-body-box-shadow`, kept as a fixed
  `rgba(0, 0, 0, 0.25)` rather than a scheme-aware mix — mixing in
  `CanvasText` turns it into a diffuse white glow in dark mode instead of a
  shadow, so a fixed black (subtle in dark mode, conventional in light
  mode) is the safer default in both.
  `--uktdd-menubar-trigger-bg-color-active` blends against `currentColor`
  instead, so its tint follows the trigger’s own authored foreground rather
  than the ambient color scheme. `color-scheme` (via the new
  `--uktdd-color-scheme` custom property, default `inherit`) is exposed so
  the popover can opt into `light dark` and follow the browser/OS
  preference regardless of the host page — it defaults to inheriting the
  host page’s own `color-scheme` instead, since the popover is page content
  rather than OS chrome. The body’s text color now reads from
  `--uktdd-body-color` instead of `color: inherit`, so it no longer picks
  up a fixed, non-scheme-aware text color from a shared ancestor. This
  changes the rendered colors of a dropdown using the defaults; override
  the custom properties to keep a previous look.

## 1.0.0-alpha.7

### Major Changes

- 06ab6fa: Replace the `--uktdd-body-position-try-fallbacks` list with two
  fixed slots, `--uktdd-body-position-try-fallback-1` and
  `--uktdd-body-position-try-fallback-2`, and rename the submenu’s list to
  the singular `--uktdd-submenu-position-try-fallback`

    The author fallbacks sit between the primary placement and the appended
    fills, and the component’s budget is exactly two of them (two author
    fallbacks + two fills = four, plus the base = the spec’s guaranteed
    five-option floor). As a comma-separated list, that limit was only
    documented, and a third entry silently pushed a fill past the floor,
    letting a trigger near a viewport edge open off-screen. Splitting the
    list into two named slots makes the two-option budget structural: there
    is no third slot to overflow into. The submenu, which affords a single
    author fallback, likewise becomes a single named slot.

    Migration: set `--uktdd-body-position-try-fallback-1` and `-2` where
    you previously set the two entries of
    `--uktdd-body-position-try-fallbacks` (the direction-recipe table in
    the README lists the per-direction values), and
    `--uktdd-submenu-position-try-fallback` (singular) where you set the
    submenu list.

    Also adds a shipped no-op placement, `--uktdd-noop`, for a recipe with
    a single meaningful fallback (a centered menu, say): set slot 1 and
    leave slot 2 as `--uktdd-noop` so it doesn’t inherit the default’s
    flip. It applies no overrides, so it evaluates as the primary placement
    and is skipped.

### Minor Changes

- 07cc5b5: Add the opt-in `--uktdd-fill-cover` last-resort placement (in no
  default list): where the block-side fills loosen the inline axis and keep
  the body beside the trigger, the cover fill keeps the strict
  start-aligned inline edge (compose `--uktdd-fill-cover flip-inline` for
  end alignment) and loosens the block axis instead, sizing the body to the
  viewport’s full block size — covering the trigger — so a too-tall menu
  gets the whole viewport to scroll in rather than one side of it. It is
  rejected whenever the body is too wide for the trigger-to-viewport-edge
  inline region, so listing it before the guaranteed pair
  (`--uktdd-body-fill-fallbacks: --uktdd-fill-cover, --uktdd-fill-bottom, --uktdd-fill-top`)
  applies it only when the body already fits horizontally, with the pair
  still rescuing corner triggers. Three fills leaves room for at most two
  author fallback slots — six position options total, within the limit
  every current engine evaluates (Chromium caps at six; Safari and Firefox
  go well beyond). Drop to one author fallback to keep the whole list
  within the spec’s guaranteed floor of five. Avoid it on searchable
  dropdowns — the body overlays the trigger’s input while open.
- 7396d2f: Budget the last-resort fill placements to the `position-try`
  evaluation limit so a too-tall body flips and scrolls instead of opening
  off-screen (fixes #399)

    A too-tall body falls back to last-resort fill placements, which have
    to fit within the `position-try` evaluation limit, or an engine
    silently drops one and the body opens toward a viewport edge instead of
    flipping and scrolling. The CSS anchor positioning spec lets engines
    cap the position options list at an implementation-defined length with
    a floor of five, including the element’s base position, so only four
    fallbacks past it are guaranteed. In practice Chromium is the tightest,
    evaluating six options (five fallbacks past the base) and silently
    ignoring the rest, while Safari and Firefox evaluate many more.

    The default budget is two author fallbacks plus two named fill options,
    `--uktdd-fill-bottom` and `--uktdd-fill-top`, so no engine can silently
    drop a fill. The two author fallbacks are the single-axis flips of the
    primary (a block flip and an inline flip); the opposite diagonal flip
    is dropped to stay within the floor. The cost of dropping the diagonal
    is that a trigger crammed into the corner diagonal to the primary
    opening direction lands in a fill rather than a fourth natural
    placement. Each fill pairs a single-side `position-area`
    (`block-end`/`block-start`, spanning all inline tiles so it can never
    be rejected for horizontal overflow) with
    `justify-self: anchor-center`, which centers the body over the trigger
    and shifts it inward as needed to stay on-screen (the explicitness
    matters: `span-all`’s default alignment centers without that shift, so
    near a corner it would overflow and be rejected). A fill is only
    rejected when its side is shorter than the body’s `min-block-size`
    floor, and each fill caps that floor at the larger side (roughly half
    the viewport, the most a block-centered trigger can guarantee), so at
    least one of the pair always fits, no additional height cap needed. The
    pair is appended via the new `--uktdd-body-fill-fallbacks` custom
    property, so upward-opening dropdowns can flip its order to keep the
    last-resort fill on their preferred side. (Submenus have their own
    last-resort fills, `--uktdd-submenu-fill-fallbacks`, rather than
    reusing this pair — see the separate submenu changeset.)

    In the fill placements the body spans the trigger instead of keeping
    the primary placement’s edge alignment. Consumer overrides stay within
    the budget: the two `--uktdd-body-position-try-fallback-1`/`-2` slots
    plus the two fills, and the single
    `--uktdd-submenu-position-try-fallback`.

    Also fixes the submenu rule’s `--uktdd-body-gap: 0` override: the
    unitless zero made the fill options’
    `calc(100% - var(--uktdd-body-gap) * 2)` block-size invalid
    (`<percentage> - <number>`), so every fill option was evaluated at
    natural size and rejected — submenu fill fallbacks never applied, and a
    submenu taller than the space beside its parent item overflowed the
    viewport instead of filling and scrolling. The zero now carries a unit
    (`0px`).

- d0a147b: Keep a too-tall submenu beside its parent instead of covering
  the parent menu, and give submenus their own last-resort fills decoupled
  from the body’s fills

    Previously a submenu that fit nowhere beside its parent fell back to
    the body’s block-side fills (`--uktdd-body-fill-fallbacks`), which
    cover the anchor — wrong for a submenu, since macOS never covers a
    parent menu with its submenu, and it coupled the two: flipping the
    body’s fill pair for an upward-opening dropdown silently reordered its
    submenus’ rescue too. That list was also five fallbacks, one past the
    spec’s guaranteed floor.

    Submenus now use a new `--uktdd-submenu-fill-fallbacks` (default
    `--uktdd-submenu-fill, --uktdd-submenu-fill flip-inline`) and a new
    `--uktdd-submenu-fill` placement: a full-height fill on each inline
    side that spans the viewport’s block axis (a bare `inline-end` keyword,
    the block-axis mirror of `--uktdd-fill-bottom`) and anchor-centers on
    the block axis, so a submenu taller than the room beside its parent
    fills the viewport height next to the parent item and scrolls —
    shifting on-screen even when the parent sits near the block-end edge —
    rather than covering the parent menu. The submenu list is now one
    author fallback plus these two fills, three past the base and within
    the spec’s five-option floor (no reliance on an engine evaluating past
    it), and independent of `--uktdd-body-fill-fallbacks`.

    The one case this gives up versus covering the parent — a submenu wider
    than the space on either side of its parent — is out of scope for the
    narrow columns of a macOS-style menu; a consumer who needs it can
    append `--uktdd-fill-bottom, --uktdd-fill-top` to
    `--uktdd-submenu-fill-fallbacks` (the single
    `--uktdd-submenu-position-try-fallback` slot leaves room for those two
    extra fills within the evaluation limit).

## 1.0.0-alpha.6

### Patch Changes

- a2eb341: Fall back to the placeholder for an unmatched searchable value

    A searchable dropdown’s displayed label derives from the child whose
    `data-ukt-value` matches the `value` prop. When no child matched, it
    fell back to rendering the raw `value` string — but a value is an
    identity, not display text, so an unmatched value put the identifier
    (e.g. `warm`) in the input instead of showing the placeholder. An
    unmatched `value` now falls back to the placeholder (an empty input).
    The exception is `allowCreate`, where an unmatched value is an entry
    the user created (a typed value not among the items) and still displays
    as typed. Pass a `{ label, value }` pair to show a specific label for a
    value with no matching item.

## 1.0.0-alpha.5

### Major Changes

- 0f2a467: Make the authored placement direction win whenever it fits,
  instead of letting `position-try-order: most-height` override it. The
  body (and each submenu) now uses its `--uktdd-body-position-area` primary
  placement — and then its `--uktdd-body-position-try-fallbacks` in order —
  accepting the first that fits at the box’s natural size, and only
  squeezing-and-scrolling as a last resort. Previously
  `position-try-order: most-height` re-sorted the candidates by available
  height, so a dropdown told to open above with ample room above could
  still open below merely because the viewport had more empty space there.

    Removed `position-try-order: most-height` from `.uktdropdown-body` and
    dropped the `100%` term from its base `max-block-size` (a placement is
    now accepted only when the body fits it at natural size, so it no
    longer silently shrinks under the primary). When the body fits nowhere
    at natural size, four appended `--uktdd-fill` fallbacks size it to the
    available block-axis space and let `.uktdropdown-content` scroll,
    staying as close to the primary placement as possible: same side first,
    flipping inline alignment only to escape a horizontal-overflow
    rejection, and flipping to the opposite block side only when the
    preferred side is under `--uktdd-body-min-height`. Submenus gained a
    `min-block-size` so the same too-short-side rejection applies to them.

    **Migration:** if you relied on `most-height` to auto-open a dropdown
    toward whichever side had more room (for example the README’s
    centered-menu recipe, which flipped `bottom span-all` to `top span-all`
    on the taller side), it now stays on its primary side while that side
    can hold the body and flips only when the body doesn’t fit there. Set
    `--uktdd-body-position-area` to the side you actually want as the
    default, and list the flipped side first in
    `--uktdd-body-position-try-fallbacks`. If you referenced `--uktdd-fill`
    as a custom `@position-try` name, rename yours — it’s now shipped by
    the package.

- 78c7086: Render submenus in the top layer via `popover="manual"`, the
  same way the body already is, so no ancestor — including the body’s own
  top-layer popover box — can become the containing block for a submenu and
  shift its anchor placement. Previously each submenu was a plain
  `position: fixed` element, so its placement depended on which box the
  browser treated as its containing block. In Safari (which, per spec,
  shifts a `position-area` box back inside its containing block on both
  axes) the submenu was clamped into the parent menu’s box and rendered
  overlapping its parent item instead of flush to the item’s inline-end
  edge; Chrome happened to look correct only because of a Chromium bug that
  skips the inline-axis shift.

    The submenu’s disclosure is now driven by its popover open state
    (`showPopover`/`hidePopover`, tracked to the parent item’s expanded
    state) rather than a CSS `display` toggle, matching the body. This also
    makes submenus immune to a transformed/filtered/contained ancestor
    becoming their containing block, the same guarantee the body gained
    from top-layer rendering. Consumers styling `[data-ukt-submenu]` should
    not set `display` on it (the popover open state controls visibility)
    and should expect it to render in the top layer.

### Minor Changes

- 8e47cee: Derive a bare value’s label from the matching child

    Showing the current value’s label in a controlled searchable dropdown
    previously meant passing a `{ label, value }` pair. When you render the
    body yourself, the dropdown now reads the label from the child whose
    `data-ukt-value` matches a bare string `value` — so
    `<li data-ukt-value="warm">Warm & Welcoming</li>` with `value="warm"`
    displays “Warm & Welcoming” with no extra prop. The derived text
    approximates the item’s rendered `innerText`; pass a `{ label, value }`
    pair to override it when that isn’t what you want shown.

- d3a24b8: Add listbox and menu item roles

    On open, the dropdown fills in the ARIA roles a consumer hasn’t set:
    `option` on items in a searchable (listbox) dropdown and `menuitem` in
    a menu — and always `menuitem` inside a submenu, which is itself a
    menu. The `<ul>`/`<ol>` wrappers around items get `role="presentation"`
    so the listbox/menu owns its items directly instead of through an
    intervening list. A natively interactive item (button, link, input) and
    any item with a consumer-set role keep their own role, and a submenu
    parent item in a listbox gets no role at all (its disclosure ARIA is
    invalid on an `option`). (`aria-selected` on the current option is set
    by the reveal-on-open behavior — unless aria-selected is
    consumer-authored, in which case selection ARIA is left entirely to the
    consumer.)

- a8111ed: Reveal the current value when the dropdown opens

    A controlled dropdown now opens with the item whose `data-ukt-value`
    matches `props.value` made the active item (so keyboard navigation
    starts from it) and scrolled into view — so a long list opens showing,
    and scrolled to, the current selection instead of the top. In a
    searchable (listbox) dropdown the item is also marked `aria-selected`
    (`aria-selected` isn’t valid on a `menuitem`, so menus get the active
    highlight without it). The persistent selection tint is themeable via
    the new `--uktdd-body-bg-color-selected` custom property.

- bc8cbbe: Accept a `{ label, value }` pair for the value prop so item
  labels can differ from values

    The `value` prop was a single string doing double duty: the searchable
    input’s displayed text _and_ the identity compared against each item’s
    `data-ukt-value` for change detection. When an item’s stored value
    differs from its human-readable label (e.g. a copy-voice id `warm`
    shown as “Warm & Welcoming”), those two roles conflict — displaying the
    label forces `value` to _be_ the label, so submitting reports the label
    and consumers have to map it back to an id. `value` now also accepts a
    `{ label, value }` pair — the same shape `onSubmitItem` reports back,
    so a controlled consumer can feed back what it received. `value` drives
    change detection and item matching; `label` is shown as the searchable
    input’s value. A bare string still works unchanged (its value and label
    are the same). The pair shape is exported as the `ItemValue` type,
    mirroring `Item`; it’s also the shape of an `Item`’s `path` entries,
    replacing the `ItemPathEntry` export.

## 1.0.0-alpha.4

### Major Changes

- 2e7d1f1: Rename the body’s `@position-try` fallback blocks from
  `--uktdd-top-left` / `--uktdd-top-right` / `--uktdd-bottom-left` /
  `--uktdd-bottom-right` to `--uktdd-top-start` / `--uktdd-top-end` /
  `--uktdd-bottom-start` / `--uktdd-bottom-end`, and switch their
  `position-area` values (and the default `--uktdd-body-position-area`)
  from physical `top`/`bottom` + `span-left`/`span-right` to logical
  `block-start`/`block-end` + `span-inline-start`/`span-inline-end`.

    The old names described the direction the body extends toward, which
    reads backwards from what they actually mean: each block is named for
    the edge that stays flush with the trigger, not the direction the body
    grows — `top-left` opened above the trigger with their **left** edges
    flush, so the body extended toward the right. Renaming to `start`/`end`
    removes that ambiguity and matches the submenu’s fallback
    (`--uktdd-submenu-inline-start`), which already used logical keywords.

    Switching to logical values also makes the default direction (and all
    four named recipes) RTL-correct: the body now opens toward the
    trigger’s actual inline-end edge in RTL instead of always opening
    toward the physical right. This is a no-op for LTR documents, where
    `inline-end` is `right`. `block-start`/`block-end` replace
    `top`/`bottom` rather than mixing with the logical inline keywords —
    `position-area` doesn’t allow pairing a physical keyword on one axis
    with a logical one on the other — and read as `top`/`bottom` in the
    near-universal horizontal-tb writing mode.

    **Migration:** if you referenced any of the renamed `@position-try`
    block names in `--uktdd-body-position-try-fallbacks`, or set
    `--uktdd-body-position-area`/`--uktdd-submenu-position-area` directly
    with `top`/`bottom`/`span-left`/`span-right`, update them:

    ```css
    /* before */
    .my-dropdown {
        --uktdd-body-position-area: bottom span-left;
        --uktdd-body-position-try-fallbacks:
            --uktdd-top-right, --uktdd-bottom-left, --uktdd-top-left;
    }

    /* after */
    .my-dropdown {
        --uktdd-body-position-area: block-end span-inline-start;
        --uktdd-body-position-try-fallbacks:
            --uktdd-top-end, --uktdd-bottom-start, --uktdd-top-start;
    }
    ```

    See the README’s
    [Changing the Default Direction](https://github.com/acusti/uikit/blob/main/packages/dropdown/README.md#changing-the-default-direction)
    section for the full cheatsheet of the four direction pairs.

## 1.0.0-alpha.3

### Minor Changes

- 2b4001c: Add an `openOnHover` prop to open a Dropdown on pointer hover

    Setting `openOnHover` opens the dropdown as soon as the pointer hovers
    the trigger. It closes a short moment after the pointer leaves the
    trigger and body entirely — the close is delayed so crossing the gap
    between them, or a placement fallback moving the body somewhere the
    pointer briefly leaves, doesn’t flicker-close it. Click and keyboard
    opening (Enter/Space while focused) keep working as usual alongside it.
    The prop only applies to a top-level Dropdown; a submenu already
    discloses on hover intent, so `openOnHover` is ignored (and warns) on a
    nested Dropdown.

## 1.0.0-alpha.2

### Patch Changes

- ca0f949: Keep a Menubar engaged when the pointer moves onto a non-menu
  control

    A `Menubar` now tracks an explicit menu-mode: opening a trigger’s menu
    (by click or keyboard) engages the bar, and it stays engaged until a
    deliberate dismissal (Escape, a click outside the bar, or selecting an
    item). While engaged, hovering a non-menu control placed alongside the
    dropdowns — e.g. a plain button — closes the open menu but keeps the
    bar engaged, so hovering back onto a trigger reopens a menu without
    another click. Previously such a hover did nothing (the open menu
    stayed put), and the bar was only ever “active” while a menu happened
    to be open. Sliding across the gaps between triggers still leaves the
    open menu alone, so menu-to-menu hovering stays seamless.

## 1.0.0-alpha.1

### Patch Changes

- fb4531d: Let a Dropdown nested inside a non-menu dropdown be an
  independent menu

    A `Dropdown` nested inside another `Dropdown`'s body was promoted to a
    submenu whenever it was itself a menu, regardless of the outer dropdown
    — so an independent, click-to-select picker embedded in a
    `hasItems={false}` dialog had no way to work (as a submenu it needed
    hover-intent to open, and the `hasItems={false}` escape hatch also
    disables item selection). Submenu context is now provided only by
    _menu_ dropdowns, so a `Dropdown` nested inside a `hasItems={false}`
    dropdown renders as an independent anchored dropdown with normal
    click-to-open and click-to-select on its `data-ukt-value` items. Nested
    submenus (menu-in-menu) and info popovers (`hasItems={false}` nested
    anywhere) are unchanged.

## 1.0.0-alpha.0

### Major Changes

- 9ef9990: Remove the `minHeightBody` and `minWidthBody` props

    These props were only sugar for the `--uktdd-body-min-height` /
    `--uktdd-body-min-width` CSS custom properties, and they had no `max`
    counterparts (max sizing was already CSS-only), so they left the sizing
    API half in props and half in CSS. Placement and sizing are customized
    in CSS, so set the body’s minimum size with the CSS variables directly
    — e.g. `style={{ '--uktdd-body-min-width': '180px' }}` or a rule on the
    dropdown’s class. The `style` prop’s type now accepts the component’s
    CSS custom properties, so that inline form type-checks without a cast.

- a14147e: Render the dropdown body in the top layer and add margin-based
  gap knobs for robust anchor positioning

    The dropdown body now renders in the top layer via `popover="manual"`.
    A top-layer element’s containing block is always the viewport, so an
    ancestor with a `transform`, `scale`, `filter`, `backdrop-filter`,
    `perspective`, `will-change: transform`, or `contain` can no longer
    capture the `position: fixed` body and break its placement —
    `position-try` fallbacks that used to stop firing (and base
    `position-area` directions that could resolve to the wrong side) now
    work regardless of a consumer’s ancestors, so consumer-side
    de-transforming workarounds are no longer needed.
    - Dismissal stays under the component’s control (`popover="manual"`
      plus the existing `mousedown`/`mouseup`/`focusin` listeners on
      `document` and the owner document), so outside-click, focus, and
      iframe handling are unchanged and searchable/text-input triggers —
      whose input sits outside the body — keep the body open while you
      interact with them, which native light-dismiss (`popover="auto"`)
      would not
    - Submenus still anchor to their parent item and escape the body’s
      `overflow: hidden` in the top layer; the body’s `z-index` is dropped
      since the top layer handles stacking, and the UA popover box resets
      (`inset`/`block-size`/`margin`/`border`/`padding`) are applied at a
      specificity that also overrides a consuming app’s global `[popover]`
      styles, so neither the UA defaults nor a consumer’s popover CSS can
      break the anchor-positioning layout
    - New `--uktdd-body-gap` and `--uktdd-submenu-gap` custom properties
      (default `0`) express the space between the trigger and the body (as
      a symmetric `margin-block`) and between a parent item and its submenu
      (as `margin-inline`). A margin auto-reverses to the attached side
      when `position-try` flips the box and establishes no containing
      block, so it is safe on dropdowns with submenus
    - **Breaking:** the `--uktdd-body-translate` and
      `--uktdd-submenu-translate` custom properties are removed.
      `--uktdd-body-gap`/`--uktdd-submenu-gap` cover the trigger↔body and
      item↔submenu spacing; for an offset a gap can’t express (a horizontal
      nudge or a deliberate overlap), set `translate` on
      `.uktdropdown-body` directly
    - README documents the top-layer rendering, the gap knobs, and that a
      `center` `position-area` tile never flips (use a full-width
      `span-all` tile to center over the trigger instead)

### Minor Changes

- 9f9e85f: Add nested submenus and the Menubar component

    Dropdowns now compose: nesting a `Dropdown` inside another dropdown’s
    body renders it as a parent item that discloses a submenu, and the new
    `Menubar` named export combines sibling dropdowns into a macOS-style
    menu bar.
    - Submenus nest to arbitrary depth and are declared either by nesting
      `Dropdown` components or by authoring the `data-ukt-submenu` markup
      protocol directly — the component form compiles to the attribute form
    - Parent items disclose and never submit; `onSubmitItem` fires only for
      leaf items, and the `Item` payload gains a `path` array reporting the
      leaf’s ancestor parent items (empty for top-level items)
    - macOS-style disclosure: a parent item highlights immediately when it
      becomes active (pointer or arrow keys) and discloses its submenu
      after a short intent delay with the highlight staying on the parent;
      → dives into the submenu, ← surfaces back out, and Escape closes the
      whole menu and returns focus to the trigger
    - The active path is one `data-ukt-active` item per open level, with
      the deepest item getting the primary highlight and ancestors a muted
      one (new `--uktdd-body-bg-color-path`/`--uktdd-body-color-path`
      custom properties); parent-item open state is carried by
      `aria-expanded`
    - Submenus reuse the anchor-positioning layout model (the expanded
      parent item is the anchor) with new `--uktdd-submenu-position-area`,
      `--uktdd-submenu-position-try-fallbacks`, and
      `--uktdd-submenu-translate` custom properties; parent items render a
      macOS-style disclosure chevron (drawn in CSS, restylable via
      `[aria-haspopup='menu']::after`), and submenu bodies get an explicit
      text color via the new `--uktdd-body-color` custom property (default
      `canvastext`) so an active parent’s highlight color can’t inherit
      into its submenu’s items
    - The `--uktdd-body-translate` default changed from `0 0` to the
      rendering-identical `none`: any other value makes the body a
      containing block for its fixed-position submenus, which constrains
      and clips them, so translate nudges are now opt-in per dropdown and
      documented as incompatible with submenus
    - Parent items and submenus get ARIA filled in automatically
      (`aria-haspopup`/`aria-expanded`/`aria-controls` and
      `role="menu"`/`id`), only where the consumer hasn’t set it
    - `Menubar` renders `role="menubar"`, keeps at most one menu open,
      switches menus on hover once any menu is open, roves focus between
      triggers with ←/→ (sliding the open menu when one is open, wrapping
      at the ends), gives the open menu’s trigger an active-state
      background (new `--uktdd-menubar-trigger-bg-color-active` custom
      property, tinting over the trigger’s own background), and supersedes
      the `group` prop, which was declared in the `Props` type but never
      implemented and has been removed
    - A `Dropdown` nested with `hasItems={false}` isn’t a submenu — it
      renders as an independent anchored dropdown inside the outer body
      (e.g. an ℹ️ info popover next to an input in a form dropdown);
      interacting with it doesn’t close or submit the outer dropdown, and
      Escape closes the innermost open dropdown first

- 38c4851: Add mouse-intent (safe-area) tracking so submenus don't close
  when the pointer cuts diagonally toward them

    When a submenu is open and the pointer moves diagonally from the parent
    item toward the submenu, its path often crosses sibling items in the
    parent menu. Previously that collapsed the submenu the instant the
    pointer touched a sibling. Now the dropdown tracks the triangle from
    where the pointer left the parent item to the open submenu's two near
    corners (the macOS "diagonal" behavior): while the pointer stays inside
    that triangle it's heading toward the submenu, so the submenu stays
    open even over sibling items. A pause inside the triangle (rather than
    continued motion) gives up and switches to the item under the pointer,
    and a direct move onto a sibling (outside the triangle) switches
    immediately as before. Pointer-only; keyboard navigation is unaffected.

## 0.57.0

### Minor Changes

- cc77ba4: Stop firing onSubmitItem with an empty value when a
  non-searchable dropdown is submitted with no item active

    A menu-style (non-searchable) Dropdown defaults to `allowEmpty`, so
    pressing Enter/Space with nothing highlighted — or releasing the
    pointer on non-item menu chrome (a title, padding, the list gap) —
    fired `onSubmitItem({ value: '' })`. Consumers that pass the submitted
    value straight through (for example casting it to an enum) could
    persist that empty value and trip downstream validation. An empty value
    is now only emitted when the dropdown has a text input to source it
    from — a searchable dropdown's input, or a text input inside a custom
    trigger; a dropdown with no input and nothing selected is a no-op.
    Submitting an item whose `data-ukt-value` is explicitly empty still
    works. `allowEmpty` is now also enforced when `allowCreate` is set:
    submitting a cleared input with no active item no longer emits an empty
    value when `allowEmpty={false}`.

### Patch Changes

- f86e693: Rebuild with the modernized build pipeline

    The published artifacts are now built with @vitejs/plugin-react v6 (oxc
    JSX transform) with the React Compiler applied via
    @rolldown/plugin-babel and `reactCompilerPreset`, replacing the
    previous plugin-react v5 Babel pipeline; type declarations are emitted
    by the native TypeScript 7 compiler instead of unplugin-dts. Output is
    verified equivalent: React Compiler memoization is present with zero
    compiler bailouts, and declarations are unchanged apart from preserving
    inline `type` qualifiers on imports. No API or behavior changes.

- Updated dependencies [f86e693]
    - @acusti/use-keyboard-events@0.11.1

## 0.56.0

### Minor Changes

- ddef614: Add ARIA wiring to the trigger and body so screen readers can
  associate them. The trigger automatically receives `aria-haspopup`,
  `aria-expanded`, and `aria-controls`, and the open body element receives
  a matching `role` and an `id`. The popup role adapts to the dropdown’s
  mode: `listbox` for `isSearchable`, `menu` for the default item-selection
  mode, and `dialog` when `hasItems={false}` (interactive form content).
  Consumer-provided triggers are cloned with these props only when they
  haven’t already been set, so existing ARIA overrides win.

    Also: replace the `JSX.Element` type in the `Props.children` union with
    `ReactElement` (identical at runtime, more portable across React 19+
    type setups), and improve README docs — stronger "don’t double-pad"
    guidance for `.uktdropdown-content`, a callout explaining _why_
    `hasItems={false}` matters on the Interactive Content example, and a
    cross-link from the Layout Model to the End-Aligned placement recipe.

## 0.55.1

### Patch Changes

- d358734: Polish dropdown sizing defaults by removing
  `scrollbar-gutter: stable` from `.uktdropdown-content` and by only
  emitting `--uktdd-body-min-height` when `props.minHeightBody` is
  explicitly provided. This avoids reserving an empty gutter for
  always-visible scrollbars when the dropdown isn’t scrollable and keeps
  the default `30px` min-height in the CSS and not as inline styles.

## 0.55.0

### Minor Changes

- be600a5: Improve `Dropdown` fit-available-space behavior by moving to a
  more CSS-first anchor-positioning model.

    The dropdown body now behaves as a content-sized anchored shell with an
    internal content region:
    - uses `position: fixed` with CSS anchor positioning
    - uses `position-area` plus `position-try-order: most-height`
    - prefers sizing from content, then constrains to available space
    - scrolls internally when contents exceed the available space
    - removes the previous JS-based ancestor clipping / max-height
      measurement logic and dependency on @acusti/use-bounding-client-rect

    This makes dropdown placement and sizing faster, more reliable, and
    less sensitive to intermediate overflow containers/scroll regions (e.g.
    a kanban column).

    The component now also exposes low-level CSS-variable customization for
    placement:
    - `--uktdd-body-position-area`
    - `--uktdd-body-position-try-fallbacks`
    - `--uktdd-body-translate`

    The rendered structure now includes:
    - `.uktdropdown-body` as the anchored outer shell
    - `.uktdropdown-content` as the inner scrollable region

    Note that existing sizing props such as `minHeightBody` are still
    supported.

    Migration:
    - If you customized dropdown placement with `top`, `left`, `right`,
      `bottom`, or `anchor()` inset overrides on `.uktdropdown-body`,
      replace those with the new CSS variables instead.
    - If you added padding or overflow styles directly to
      `.uktdropdown-body`, move them to `.uktdropdown-content`.
    - Styles affecting placement, width, min/max sizing, shadow, or
      background should remain on `.uktdropdown-body`.
    - If you relied on the old behavior that constrained dropdown height to
      the nearest overflow ancestor, note that this logic has been removed.
      Dropdowns now size against available viewport space and scroll
      internally.
    - If you need an edge-aligned menu, prefer setting placement/alignment
      only and let the body remain content-sized.
    - The high-level tuple API is unchanged: continue passing
      `[trigger, body]` for custom triggers, with the trigger first and the
      body second.

    Example migration:

    ```css
    /* before */
    .my-dropdown .uktdropdown-body {
        right: anchor(right);
        left: revert;
        margin-right: 12px;
        overflow: auto;
        padding: 16px;
    }

    /* after */
    .my-dropdown {
        --uktdd-body-position-area: bottom span-left;
        --uktdd-body-position-try-fallbacks:
            --uktdd-top-right, --uktdd-bottom-left, --uktdd-top-left;
        --uktdd-body-translate: -12px 0;
    }

    .my-dropdown .uktdropdown-content {
        padding: 16px;
    }
    ```

## 0.54.1

### Patch Changes

- ab39855: Allow non-string (i.e. ReactNode) `props.label` values for
  Dropdown

## 0.54.0

### Minor Changes

- 8a6fd7f: Refactor CSS handling to minify styles in the prod build via
  lightningcss and remove now useless @acusti/styling dependency (no
  benefit from its minification functionality)

## 0.53.0

### Minor Changes

- 48c735b: Use CSS anchor-scope to dramatically simplify Dropdown anchor
  positioning and avoid the need for custom styles for each Dropdown
  instance rendered on the page

### Patch Changes

- f578799: Remove auto-width constraints functionality that was causing
  buggy behavior in some edge cases

## 0.52.0

### Minor Changes

- 1f2f96f: **Breaking:** Dropdown now automatically invokes click events on
  buttons and links within dropdown items when triggered via keyboard
  navigation or mouse. When a dropdown item contains exactly one `button`,
  `a[href]`, `input[type="button"]`, or `input[type="submit"]` element,
  that element's click handler will be invoked in addition to the
  `onSubmitItem` callback. This ensures buttons and links within dropdown
  items work consistently whether activated by mouse or keyboard.

    This is considered breaking because the automatic click delegation may
    trigger navigation or other side effects in existing dropdowns that
    contain buttons or links, though in most cases this will be the desired
    behavior.

## 0.51.0

### Minor Changes

- c7e0e28: Add support for `onActiveItem` prop (mirroring the existing
  `onSubmitItem` prop) that is triggered whenever the active Dropdown item
  changes

### Patch Changes

- 0d6411e: Prevent theoretical edge cases when handling active item change
  that could clear active item state erroneously

## 0.50.1

### Patch Changes

- e4f91f3: Fix dropdown hydration errors by using react’s useId hook

## 0.50.0

### Minor Changes

- b587309: Update all React components to use the modern (v17+)
  [React JSX transform](https://legacy.reactjs.org/blog/2020/09/22/introducing-the-new-jsx-transform.html)

### Patch Changes

- Updated dependencies [b587309]
    - @acusti/styling@2.1.0

## 0.49.0

### Minor Changes

- f16767f: Introduce optional `minHeightBody` and `minWidthBody` props to
  limit how small the automatically calculated max-width and max-height
  dimensions can be, and default them to 30 (min-height) and 100
  (min-width)
- adb5bc9: Round the dropdown body max-width and max-height to the nearest
  integer
- ed100d7: Improve positioning reliability and flexibility by explicitly
  setting the values for top, bottom, left, and right for all anchored
  positions
- c8f92a8: Improve type ergonomics by allowing Dropdown’s `props.children`
  to be a readonly array (enables `['trigger', 'body'] as const`)
- 86b1448: Pass-in an explicit `href` prop for the anchoring `<style>`
  element to avoid the need to dynamically calculate one based on the style
  contents

## 0.48.1

### Patch Changes

-   - Updated dependencies
        - @acusti/styling@2.0.1

## 0.48.0

### Minor Changes

- f87de22: Refactor @acusti/dropdown off of @acusti/use-is-out-of-bounds by
  implementing support for CSS anchor positioning as the way to support
  collision detection. This includes some fundamental changes to the base
  styles applied to `.uktdropdown`, including that it is no longer
  `position:relative` and no longer `display: inline-block`. All of the
  positioning and anchoring logic is implemented via plain CSS with useful
  defaults, so updating the behavior is as simple as providing your own
  styles to override the low-specificity styles rendered by the component.
  See `packages/docs/stories/Dropdown.stories.tsx` and
  `packages/docs/stories/Dropdown.css` for examples of how that works.

### Patch Changes

- Updated dependencies [3f2cee2]
    - @acusti/use-bounding-client-rect@2.0.1

## 0.47.0

### Minor Changes

- e42f474: Use vite in library mode to build all packages and cleanup the
  build artifacts to only include required files. This means no more test
  files in the build and no more src/ directory.
- d328a73: Adapt package to use react-compiler as part of vite build
  process and to remove all manual memoization. Also includes some small
  changes to strictly follow react-compiler’s rules of react and to
  workaround as-of-yet unimplemented features involving mutating
  destructured component props and the nullish coalescing assignment
  operator.

    **Note:** this is a breaking change because the packages now depend on
    react v19+ and are no longer compatible with anything before the
    introduction of the react/compiler-runtime.

### Patch Changes

- Updated dependencies [e42f474]
- Updated dependencies [d328a73]
    - @acusti/matchmaking@0.10.0
    - @acusti/styling@2.0.0
    - @acusti/use-is-out-of-bounds@0.15.0
    - @acusti/use-keyboard-events@0.11.0

## 0.46.1

### Patch Changes

- 29e79c3: Update react peerDependencies to include experimental releases
  of react so it can be used with the new Activity and ViewTransition
  components
  ([reference](https://react.dev/blog/2025/04/23/react-labs-view-transitions-activity-and-more))
- Updated dependencies [29e79c3]
    - @acusti/styling@1.1.1
    - @acusti/use-is-out-of-bounds@0.14.1
    - @acusti/use-keyboard-events@0.10.1

## 0.46.0

### Minor Changes

- Update all NPM and CI dependencies to latest, including eslint,
  typescript (v5.8.3), vitest, babel, and node-gyp, resolving all known
  security vulnerabilities, and adopt the eslint canonical plugin and
  enable new rules.

### Patch Changes

- Updated dependencies
    - @acusti/matchmaking@0.9.0
    - @acusti/styling@1.1.0
    - @acusti/use-is-out-of-bounds@0.14.0
    - @acusti/use-keyboard-events@0.10.0

## 0.45.0

### Minor Changes

- 7e9f68d Allow @acusti/styling ^0.7.2 to support react previous react
  versions (less than v19)
- Upgrade @acusti/use-is-out-of-bounds dependency to latest v1.13.1
- Remove dependency on `@acusti/input-text` from `<Dropdown>` component by
  using a plain uncontrolled `<input>` as the trigger for searchable
  dropdowns when no trigger is passed in.

## 0.44.1

### Patch Changes

- 3f3d39d: Switch over all eslint sorting and organizing rules to use the
  Perfectionist plugin and enable the eslint no-duplicate-imports rule
- Updated dependencies [3f3d39d]
    - @acusti/use-keyboard-events@0.9.1
    - @acusti/input-text@1.9.1
    - @acusti/styling@1.0.1
