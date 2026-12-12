# @acusti/uikit-docs

The [Storybook instance](https://uikit.acusti.ca/storybook/) for uikit. It
has stories for CSSValueInput, DatePicker (with MonthCalendar), Dropdown,
InputText, useIsOutOfBounds and useKeyboardEvents. Every actively developed
package also has a page at [uikit.acusti.ca](https://uikit.acusti.ca/).

This package is private and never published.

## Commands

Most stories import their component’s source from `src`, so a change there
shows up on reload. An import by package name (`@acusti/…`) gets the built
`dist`: the DatePicker story imports `@acusti/date-picker` that way, and
the sources import their own `@acusti` dependencies that way too (Dropdown
imports `@acusti/matchmaking` and `@acusti/use-keyboard-events`). So run
`bun run build` at the repo root first, and rebuild after changing
date-picker or a package that another one depends on.

```bash
bun run dev                                  # from the root: Storybook on port 6006
bun run --filter '@acusti/uikit-docs' build  # static build to dist/
bun run --filter '@acusti/uikit-docs' tsc    # type-check the stories
```

Netlify copies the static build into the site at `/storybook/`.
