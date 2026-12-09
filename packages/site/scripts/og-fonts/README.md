# Fonts for the link-preview images

Static instances of the site’s Jost
(`src/fonts/jost-latin-wght-normal.woff2`, under the OFL in
`src/fonts/OFL-Jost.txt`) at the three weights the preview images set: 400,
500 and 700. `scripts/og.mjs` reads them during the build; they never ship
to the browser.

They exist because resvg reads neither WOFF2 nor a variable font’s weight
axis. When Jost’s variable font changes, regenerate them from it with
fontTools, from `packages/site`:

```sh
cd packages/site
pip install fonttools brotli
python - <<'PY'
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
for weight in (400, 500, 700):
    font = TTFont('src/fonts/jost-latin-wght-normal.woff2')
    font.flavor = None
    instantiateVariableFont(font, {'wght': weight}, updateFontNames=True).save(
        f'scripts/og-fonts/jost-latin-{weight}.ttf'
    )
PY
```

A swap to a licensed Futura, which the brief allows for, would replace
these with that face’s own static files at 400, 500 and 700 rather than
instances of a variable font. Each has to answer to the family name
`scripts/og.mjs` sets (its `FAMILY`), or resvg falls back to the nearest
weight it has; `scripts/og.test.mjs` checks the three weights differ.
