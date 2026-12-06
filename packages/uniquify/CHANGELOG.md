# @acusti/uniquify

## 0.9.0

### Minor Changes

- e475244: **Breaking:** `isSuffixOptional` is replaced by `forceSuffix`,
  and by default the `suffix` is only added to a value that’s taken. With
  `suffix: 'copy'`, a free “Chipmunk” gives “Chipmunk”; a taken one gives
  “Chipmunk copy”, then “Chipmunk copy 2”. Pass `forceSuffix: true` to add
  the suffix to a free value too. Where you pass `isSuffixOptional: true`,
  remove it: that is now the default.

    A value that ends in a number keeps it as part of the name, with the
    suffix after it: with “Ticket Receipt 2” taken, it gives “Ticket
    Receipt 2 copy”, whether or not “Ticket Receipt” is taken too, and with
    `identify1AsCounter` as well.

### Patch Changes

- d727582: Fix copies numbered past 99 getting the suffix a second time.
  With `suffix: 'copy'` and “Item copy 100” taken, “Item copy 100” now
  gives “Item copy 101” rather than “Item copy 100 copy”. A number of up to
  15 digits right after the suffix is always a counter, the one exception
  to a trailing number of three or more digits being part of the name.

## 0.8.2

### Patch Changes

- 672d3ed: Capitalized values now get the same treatment as lowercase ones
  when uniquify decides whether a trailing number from 2 to 99 is part of
  the name or a counter. If no other item has the same name, bare or with
  another counter, the number is kept and a counter added: with only “Item
  3” taken, “Item 3” now gives “Item 3 2” rather than “Item 4”. With “Item”
  or “Item 2” also taken, it gives “Item 4”.
- cfbea95: Fix uniquify’s counters above 99. Once “Item” through “Item 100”
  are taken, uniquify now returns “Item 101” (not “Item 100 101”). A number
  of three or more digits at the end of the value you pass in is still
  treated as part of the name, so passing “Item 100” when it’s taken
  returns “Item 100 2”.
- 9ff9bf1: Treat `separator` and `suffix` as literal text, whatever
  characters they contain. A separator with a character that’s special in
  regular expressions, such as `+`, `|` or `.`, threw “Invalid regular
  expression” or produced the wrong value, and a `$` in either could be
  expanded as a replacement pattern.
- 4b8be5f: Fix a value that ends in the `suffix` and a counter getting the
  suffix a second time. With `suffix: 'copy'` and only “section” and
  “section copy 2” taken, “section copy 2” now gives “section copy 3”
  rather than “section copy 2 copy 2”, as when duplicating a copy after the
  earlier copies were deleted.

## 0.8.1

### Patch Changes

- 3eaef36: Update uniquify to accept ReadonlyArray for items and keyPath
  parameters

## 0.8.0

### Minor Changes

- e42f474: Use vite in library mode to build all packages and cleanup the
  build artifacts to only include required files. This means no more test
  files in the build and no more src/ directory.

## 0.7.0

### Minor Changes

- Update all NPM and CI dependencies to latest, including eslint,
  typescript (v5.8.3), vitest, babel, and node-gyp, resolving all known
  security vulnerabilities, and adopt the eslint canonical plugin and
  enable new rules.

## 0.6.1

### Patch Changes

- 3f3d39d: Switch over all eslint sorting and organizing rules to use the
  Perfectionist plugin and enable the eslint no-duplicate-imports rule
