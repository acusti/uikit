# @acusti/uikit-docs

The [Storybook instance](https://uikit.acusti.ca/storybook/) for uikit. It
has stories for CSSValueInput, DatePicker (with MonthCalendar), Dropdown,
InputText, useIsOutOfBounds and useKeyboardEvents. Every package also has a
page at [uikit.acusti.ca](https://uikit.acusti.ca/).

This package is private and never published.

## Commands

Storybook imports each package’s built `dist`, so run `bun run build` at
the repo root first, and again after changing a package.

```bash
bun run dev                                  # from the root: Storybook on port 6006
bun run --filter '@acusti/uikit-docs' build  # static build to dist/
bun run --filter '@acusti/uikit-docs' tsc    # type-check the stories
```

Netlify copies the static build into the site at `/storybook/`.
