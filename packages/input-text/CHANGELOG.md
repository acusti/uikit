# @acusti/input-text

## 2.7.3

### Patch Changes

- cb164a4: Fix support for `minHeight` and `maxHeight` strings in non-px
  CSS length units (`8rem`, `20vh`, `calc(100vh - 4rem)`, `%`) in browsers
  that don’t support `field-sizing` (e.g. Firefox < 152). The fix doesn’t
  apply to browsers that support `field-sizing`, where those values already
  work correctly. A percentage resolves against a parent with a definite
  height and otherwise means no limit.

    Two behaviors change in browsers that support `field-sizing`, so check
    for either of these in your usage:

    - A `style` prop’s `minHeight` or `maxHeight` now applies when the
      matching prop is unset. It used to be overwritten with `undefined`.
    - A bare numeric string such as `maxHeight="90"` is now 90px. It used
      to be ignored as invalid CSS, so a textarea given one will now be
      clamped.

## 2.7.2

### Patch Changes

- 1769832: Keep what was typed in an `InputText` that is hidden and shown
  again

    An `InputText` now applies `initialValue` only when it changes. When an
    `<Activity>` around it is hidden and shown again, or a `<Suspense>`
    boundary around it shows its fallback and then its content again, the
    input keeps what was typed in it, and `discardOnEscape` still resets to
    `initialValue` or to the value it had when it was last blurred,
    whichever is more recent. An `initialValue` that changed while it was
    hidden is applied when it is shown.

    This fixes a regression in 2.7.1 for an `InputText` inside a
    `<Suspense>` boundary.

- 068bbec: Resize a `multiLine` input when its form is reset

    In browsers without `field-sizing: content`, a `multiLine` input now
    resizes to fit the value that a reset of its form restores, from a
    `<button type="reset">` or from `form.reset()`, instead of keeping the
    height of the text that the reset cleared.

- 23afe22: Resize a `multiLine` input to fit a new `initialValue`

    In browsers without `field-sizing: content`, a `multiLine` input now
    resizes to fit a new `initialValue` before the browser paints it. A
    note field that its parent empties after saving, for example, shrinks
    back to the height of an empty field, and an edit form’s field grows to
    fit the record it loads. The same goes for the value that Escape
    restores with `discardOnEscape`.

- 96165e5: Clear a multi-line `InputText`’s `ref` when its textarea is
  removed

    In browsers without `field-sizing: content` support, a `ref` passed to
    a `multiLine` `InputText` kept pointing at its `<textarea>` after it
    was removed. An object ref is now set to `null`, and a callback ref is
    called with `null` unless it returned a cleanup function, in which case
    the cleanup function is invoked.

- e132d47: Keep the transition timings in a `multiLine` input’s `style`

    In browsers without `field-sizing: content`, a `multiLine` input now
    keeps the transition timings from its `style` prop when it resizes.
    They were erased on each keystroke when typing re-rendered an input
    whose callback ref is written inline, and a `style` change made while
    it resized was undone.

## 2.7.1

### Patch Changes

- 7b7e42a: Show a new `initialValue` in the same render that sets it

    When `initialValue` changes in an update from a timer, a response, a
    transition or a pointer drag, the input now applies it in the same
    commit. This improves over the previous behavior, in which an input
    that had been typed in, or that was created with a non-empty
    `initialValue`, kept its old value for the current commit and didn’t
    update until a task later.

## 2.7.0

### Minor Changes

- 7ec4dda: Fix `InputText` acting on the keys of an IME composition

    `InputText` now ignores the Enter and Escape that an IME takes while
    text is being composed, so that the Enter that commits a composition
    doesn’t also submit, blur the input or finish a `doubleClickToEdit`
    edit, and the Escape that cancels one doesn’t also discard the changes
    (`discardOnEscape`) or end the edit. Both keys still reach `onKeyDown`.
    The new util it uses, `isIMEKeyEvent(event)`, is exported for external
    use.

### Patch Changes

- 175bf14: Fix the caret and IME input in an `InputText` used in the React
  controlled input pattern

    An `InputText` whose `initialValue` is set from its own
    `onChangeValue`, as in a React controlled input, no longer writes that
    value back into the input on every keystroke. In Safari, the write
    moved the caret to the end of the text after each key, ended an IME
    composition after one key, and made the characters typed after it come
    out doubled.

## 2.6.1

### Patch Changes

- b70b22f: Submit the form an input is tied to by its `form` prop on Enter

    With `submitOnEnter`, Enter now submits the form that owns the input:
    the one named by its `form` prop, wherever the input is, and otherwise
    the `<form>` it is inside. A form that the input was tied to from
    outside was not submitted before. An input inside a form whose `form`
    prop names an id that matches no form has no form owner, as in a
    browser, so Enter no longer submits the form it is inside.

- 83018f9: Leave Enter alone in a single-line `submitOnEnter` input that no
  form owns

    With `submitOnEnter`, the Enter keydown is now only prevented where it
    has a default action to stop: in a multi-line input, or in an input
    that a form owns. In a single-line input with no form it reaches the
    input’s ancestors as it would from a plain `<input>`, so a
    `hasItems={false}` `@acusti/dropdown` with `keepOpenOnSubmit={false}`
    now closes on it.

    With `keepFocusOnSubmit`, the key there now also does what the browser
    does for it: Chromium fires a `type="search"` input’s `search` event.
    Without `keepFocusOnSubmit` the input has blurred by then, so it
    doesn’t.

## 2.6.0

### Minor Changes

- 950c1c7: Add `inputMode` prop to set the virtual keyboard’s input mode

## 2.5.1

### Patch Changes

- 97e2d5d: Match React’s `autoComplete` prop type, so every valid token is
  accepted

## 2.5.0

### Minor Changes

- 9e12c44: Forward aria-\* attributes and role to the underlying input

    `Props` didn’t include any of the ARIA attributes, so an `aria-label`
    or an `aria-describedby` passed to `InputText` was both a type error
    and silently dropped — the only accessible name available was one
    supplied by a wrapping `<label>`. It also meant a parent that annotates
    its trigger by cloning it, like `@acusti/dropdown`, couldn’t give an
    `InputText` trigger the combobox semantics it injects.

    `Props` now intersects React’s `AriaAttributes` and adds `role`, and
    any of those props not consumed by the component are spread onto the
    `<input>` or `<textarea>`.

### Patch Changes

- 6afc8d4: Type props.ref as the element the component actually renders

    `props.ref` promised an `HTMLInputElement`, but under `multiLine` the
    component renders a `<textarea>` and the ref receives an
    `HTMLTextAreaElement`. Anything reading an input-only API off the ref
    was unsound in multi-line mode, and the README’s own chat example
    passes a ref to a `multiLine` input.

    Updated `props.ref` and the internal ref type from `HTMLInputElement`
    to `InputElement`, the union of `<input>` and `<textarea>` this package
    already exports and uses for its event handler types. Existing refs
    keep working: a narrowly typed object ref stays assignable, and so does
    a narrowly typed callback ref.

## 2.4.4

### Patch Changes

- f329612: Rebuild with a new React Compiler toolchain

    The published build now runs through a different React Compiler
    toolchain internally. Output is verified equivalent to the previous
    build: React Compiler memoization is unchanged, with zero compiler
    bailouts. No API or behavior changes.

## 2.4.3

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

## 2.4.2

### Patch Changes

- 518150d: Add support for forwarding `props.onPaste` to the underlying
  input or textarea.

## 2.4.1

### Patch Changes

- eeb8097: Fix `multiLine` `InputText` keyboard handling when
  `submitOnEnter` is combined with `doubleClickToEdit`: `Shift+Enter` now
  inserts a newline instead of submitting, and pressing `Enter` on a
  focused read-only input now enters edit mode instead of submitting (plus
  regression tests covering both keyboard interactions).

## 2.4.0

### Minor Changes

- 53cd03e: Add a `keepFocusOnSubmit` prop for `InputText` so
  `submitOnEnter` can submit without blurring, which supports chat-style
  compose flows where users send consecutive messages without manually
  refocusing.

## 2.3.0

### Minor Changes

- 1574b856: Add support for `props.minHeight` for multi-line `InputText`
  elements to ensure that the textarea element is never resized shorter
  than that value and render `minHeight`/`maxHeight` as inline styles when
  using `field-sizing: content` to render auto-resizing textareas
- 8a6676ca: Allow maxHeight/minHeight to be null and add isHeightEmpty util

## 2.2.2

### Patch Changes

- 01da0b4: Add support for React 19 ref callback cleanup functions. Ref
  callbacks can now return cleanup functions that will be called when the
  element is removed or the ref changes, matching React 19’s native ref
  behavior.

## 2.2.1

### Patch Changes

- dcb8377: Update `InputText` to emit a change event when discarding via
  the Escape key with `discardOnEscape` set to `true` if the action results
  in a value change (plus new tests verifying the behavior)

## 2.2.0

### Minor Changes

- 80a69bf: Introduce a `discardOnEscape` prop that resets the input value
  to `initialValue` and blurs the input when the Escape key is pressed to
  provide users with a way to quickly revert changes and exit editing mode.
  The `discardOnEscape` prop also blurs the input on Enter, so when
  `discardOnEscape` is true, the component consumer can use `onBlur` to
  handle “submit” and the input’s value will either be the last submitted
  value if the user hit Escape or the new value if they hit Enter.

### Patch Changes

- b01d978: Simplify input ref and auto-sizing fallback logic by using
  React’s cleanup callback support for refs
- 056a91f: Refactor field sizing support logic in `InputText` to resolve
  the following eslint error: “Calling setState synchronously within an
  effect can trigger cascading renders”.

## 2.1.1

### Patch Changes

- 75d5c35: Make multi-line input auto-height resizing logic work with
  textareas that have a CSS transition on their height.

## 2.1.0

### Minor Changes

- b587309: Update all React components to use the modern (v17+)
  [React JSX transform](https://legacy.reactjs.org/blog/2020/09/22/introducing-the-new-jsx-transform.html)

## 2.0.0

### Major Changes

- d328a73: Adapt package to use react-compiler as part of vite build
  process and to remove all manual memoization. Also includes some small
  changes to strictly follow react-compiler’s rules of react and to
  workaround as-of-yet unimplemented features involving mutating
  destructured component props and the nullish coalescing assignment
  operator.

    **Note:** this is a breaking change because the packages now depend on
    react v19+ and are no longer compatible with anything before the
    introduction of the react/compiler-runtime.

### Minor Changes

- e42f474: Use vite in library mode to build all packages and cleanup the
  build artifacts to only include required files. This means no more test
  files in the build and no more src/ directory.

## 1.11.0

### Minor Changes

- c9d2af3: Use `field-sizing: content;` when supported in the current
  browser (progressive enhancement) instead of custom height logic and
  event listeners to automatically resize mutliLine InputText elements to
  fit their contents.

### Patch Changes

- 29e79c3: Update react peerDependencies to include experimental releases
  of react so it can be used with the new Activity and ViewTransition
  components
  ([reference](https://react.dev/blog/2025/04/23/react-labs-view-transitions-activity-and-more))

## 1.10.1

### Patch Changes

- 80326c9: Auto-resize multiline input height on getting layout (i.e. when
  going from `display: none` to `display: <anything-else>`). This fixes the
  behavior of multiline inputs in, for example, an HTML popover. When the
  `<textarea>` renders initially in a popover, it doesn’t get layout
  because it is in a `display: none` ancestor, so it has no dimensions when
  the initial `useEffect` runs. With this change, when the `InputText`
  component gains dimensions, we recalculate the height to fit the text
  contents. It also fires if there is, for example, a `whileInView`
  transition that takes it from collapsed to visible, or any other scenario
  where it initially renders without dimensions.

## 1.10.0

### Minor Changes

- ebcfff5: Update the flowgen command to translate the
  `InputHTMLAttributes<HTMLInputElement>` type to `React.PropsOf<'input'>`
  ([reference](https://flow-typed.github.io/flow-typed/#/env-definitions?id=jsx))
- Update all NPM and CI dependencies to latest, including eslint,
  typescript (v5.8.3), vitest, babel, and node-gyp, resolving all known
  security vulnerabilities, and adopt the eslint canonical plugin and
  enable new rules.

## 1.9.1

### Patch Changes

- 3f3d39d: Switch over all eslint sorting and organizing rules to use the
  Perfectionist plugin and enable the eslint no-duplicate-imports rule
