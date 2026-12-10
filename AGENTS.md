# AGENTS.md

Minimal repo-specific guidance for coding agents.

## Commands

Use Bun from the repository root.

```bash
bun install
bun run build
bun run buildall
bun run check
bun run dev
bun run test
bun run lint
bun run tsc
bun run format
bun run format:check
```

## Repo-specific facts

- Use the Bun that `packageManager` pins, or a later one. Bun before 1.4
  doesn’t read `bun.lock`’s lockfileVersion 2: it prints
  `Ignoring lockfile`, re-resolves every dependency and writes a new
  lockfile. Bun 1.4.0–1.4.3 reads it, but drops the `libc` and
  `hasInstallScript` fields whenever it writes it, without a warning
- `bun run build` builds workspaces in dependency order and excludes
  `@acusti/uikit-docs` and `@acusti/uikit-site`
- `bun run buildall` includes both
- `bun run check` runs `tsc`, `lint`, `format:check` and a single
  `vitest run`, all to completion, and exits non-zero if any failed. Run it
  after `bun run build`
- Netlify builds the site for deploy previews and production. CI builds it
  only to run its axe check (`test:e2e`). After changing `packages/site`,
  build it with `bun run --filter '@acusti/uikit-site' build`, which needs
  the other packages built first
- `bun run dev` starts Storybook for `@acusti/uikit-docs`
- For a single workspace, use `bun run --filter '@acusti/<pkg>' <script>`
- `gh pr create`, `gh pr edit` and `gh pr comment` take `--attach` (gh
  2.99+) to upload images and videos into the body; use it rather than
  hosting them on a branch

## Validation

- Prefer targeted validation while iterating on one package
- Before handing off broad or cross-package changes, run:

```bash
bun run build
bun run test
bun run lint
bun run tsc
bun run format
```

## Tests

- For bug fixes and behavior changes, default to red/green TDD. If a
  failing test cannot be added first for whatever reason, call that out
  explicitly.
- A guard is only as good as the narrowest thing it checks. When a fix
  validates, strips, or escapes, match its scope to the claim it protects —
  every field the return type declares, every construct the caller can
  receive — rather than the one the reproduction happened to use. Half a
  guard is worse than none: it launders the input into a shape the rest of
  the code then trusts.
- The most valuable tests exercise the functionality from the perspective
  of its real end user (the component a person interacts with, the public
  function a caller invokes). Write tests at that altitude.
- Avoid heavy module mocking. Do **not** `vi.mock` our own internal modules
  to stand in for the code under test — that tests the mock, not the
  behavior, and is brittle. Stub only true external boundaries, such as the
  network (`fetch`), a WASM binary, or a lazily loaded chunk when the test
  is about its loading, then let the real code run. This rule is about
  behavior, not ownership — it applies to widely-imported third-party
  modules too, not just our own.
- A value a component passes straight to a prop or attribute (e.g.
  `maxLength`, `popoverTargetAction="show"`) is the same: a test that
  asserts it only restates the declaration. When making such a change,
  prove it red then green in a throwaway test and say so in the PR. If the
  code doesn’t make the value’s reason clear, say why in a comment beside
  it.
- A test whose only assertion is that some element exists in the DOM is
  rarely worth writing, and often worse than nothing: it pins the shape of
  the tree rather than any behavior, so it breaks on harmless refactors
  while catching nothing a reader would miss. Assert on what a caller can
  observe — what a function returns, what a callback received, what a
  person can now accomplish in the component — not on the markup that got
  them there.
- Cover the inputs the code now **owns**, not only the input that prompted
  the change. A fix arrives with a case in hand, and testing that case
  proves the report is closed while saying nothing about everything else
  newly routed through the same lines — so the next defect turns up in code
  written an hour ago, whose suite reads as thorough. Before finishing, ask
  what this function is now responsible for and enumerate it: for something
  taking a URL, at least a query, a fragment, a relative path, a bare
  origin, and something malformed; for something reading markup, at least
  an unclosed tag, a quoted `>`, an entity, and an empty document. Write
  the ones whose result could plausibly differ, and say in each why it is
  there.
- Don’t assert on the contents of CSS, SVG, or other static asset files,
  and don’t load CSS into the test DOM to check `getComputedStyle` values.
  Tests may assert on the classes a component renders (the component/CSS
  contract), but the styles those classes resolve to belong to the
  stylesheet. Restyling should not require edits to a `.ts`/`.tsx` file.
- The exception is an accessibility check that can only be made against the
  CSS itself, such as `packages/site/src/contrast.test.ts`, which holds
  every text color and background the site’s stylesheets pair to WCAG AA.

## Code conventions

### JS and TS

- Keep acronyms all-uppercase or all-lowercase, never mixed-case: `apiKey`,
  `setAPIKey`, `parseHTML`, not `setApiKey` or `parseHtml`.
- Do not use `import('...')` type annotations. This repo enforces
  `typescript/consistent-type-imports`. Use regular type-only imports
  instead, including `import type * as Foo from '...'` for patterns like
  `importOriginal<typeof Foo>()` inside `vi.mock(...)`.
- For if/else and ternaries, write the condition without a negation and
  order the branches to match — `if (x == null) … else …` rather than
  `if (x != null) … else …`. This is about the condition rather than about
  which case is the happy path, so an early-return guard like
  `if (plan == null) return null` already satisfies it.

### React

- Prefer ternaries over logical `&&` or `||` in JSX rendering.
- Make props required by default; only mark them optional when there is a
  real default or genuine optionality.

Existing code doesn’t follow these consistently. Follow them in code you
write, and don’t restyle code you aren’t otherwise touching.

### Comments

- Comments carry what the code can’t say on its own and what a future
  reader needs, e.g. a non-obvious constraint or gotcha behind a gnarly bit
  of code, a useful reference, future TODOs, or — for a temporary
  workaround or opt-in — the condition for its removal. Don’t include
  change-history narration (“this used to be X”, “added because Y broke”)
  that `git blame` and the linked PR already record: explain why the code
  is shaped the way it is, not how it got there. That includes its
  present-tense form, describing how the approach this replaced behaves.
- Explain the code; don’t defend it. Comments that argue with an imagined
  critic — justifying where a test lives, restating the bug a rule
  prevents, pre-empting an objection nobody raised — read as thorough while
  you write them and as noise to someone trying to reach the code. Naming
  an alternative earns its place only when a maintainer would otherwise try
  it and be bitten: “why not X” is for preventing a future mistake, not for
  defending a past decision. Even then, say what this code provides that X
  would lose, not how X behaves. The test is whether a sentence is about
  something that exists: what the code has to live with (a platform, a
  library, a caller, the data) is fair subject matter, and code that isn’t
  there (the approach this replaced, an alternative nobody took) is not.
  The rest belongs in the commit message and the PR, which is where a
  reader who wants the reasoning will look.
- Comprehensibility comes first and concision second. Concision is worth
  real effort — long comment blocks pose a psychological barrier to human
  readers even before they try to read through them — but never buy it at
  the expense of being understood. When a point needs three more lines to
  land, take them.
- Write for a reader who is skimming, and who may be reading this while
  holding something else in their head. Judge what’s on the page rather
  than how it read while you wrote it: you had the whole context loaded, so
  a block that buries its point still comes out feeling coherent. Two
  checks that don’t depend on that feeling: (1) read the first sentence
  alone — if it sets the point up instead of stating it, the point is
  buried; (2) for anything past a few lines, start from one in the middle —
  if it means nothing without the lines above it, there is only one way in.
  Both are fixed with shape: break the comment into separate parts, number
  them when it helps, and open each with a short label.
- Sentence case and closing periods are for multi-sentence comments only. A
  comment that is one sentence starts lowercase and ends without a period,
  however long it runs and whichever punctuation it uses inside. Two or
  more sentences get capitals and periods throughout, including the last
  one. The same rule governs jsdoc blocks and trailing comments
  (`critique: string; // the findings from /page-critique, verbatim`).
- Identifiers and proper nouns keep their own case wherever they land,
  including as the first word:
  `// null props is what the renderer reads as pending`, but
  `// CriticFindings drops anything unbulleted`.
- Prose takes typographic quotes and apostrophes, from code comments to UI
  copy.
- Existing comments don’t follow this rule consistently (most predate it
  being written down). Match the rule, not the neighbouring comment, and
  don’t restyle comments you aren’t otherwise touching.

## Commits

- One commit per logical change, limited to the files it touches — optimize
  for useful `git blame`. Prefer a small commit fixing one thing over one
  commit fixing several unrelated things; bundle only if each fix is
  explained in the message.
- Commit messages say what changed and why, not what prompted it — no
  catch-all "Address review feedback (round 4)" messages.
- Squash a small commit into the one that introduced the feature when
  separate history adds no blame value.
- Never create merge commits. Keep history linear: rebase onto the target
  branch instead of merging it in (e.g. `git pull --rebase`,
  `git rebase origin/main`). This applies to every branch, whoever created
  it and however many people are working on it, and to every way of
  bringing in the base: resolving a PR’s merge conflicts, a “base branch
  recovered” notice, and `update_pull_request_branch` (which creates a
  merge commit) all get a rebase instead.
- To force-push a rebased or squashed `claude/` branch, write exactly
  `git push --force-with-lease --force-if-includes origin claude/<branch>`,
  with no `-u` and nothing after the branch name. `.claude/settings.json`
  lets Claude Code run that and `git commit --amend …` without a prompt;
  any other form of either still goes through the permission check.

## Stacked pull requests

- When a change builds on another open PR, or touches files it touches,
  branch from that PR’s branch instead of `main` and open the new PR with
  that branch as its base. Say in each PR’s body which PR it sits on, and
  that it merges after it.
- The maintainer links stacked PRs into a GitHub stack. Once they’re
  linked, GitHub retargets each PR when the one below it merges, and
  rebases it onto its new base, so after a merge don’t retarget or rebase a
  linked PR by hand.
- GitHub’s rebase can stop on a conflict with something else that has
  landed on `main`. Then rebase the branch yourself with
  `git rebase --onto origin/main <old base SHA>`, where the old base SHA is
  the lower PR’s head when it merged. `--onto` drops the lower PR’s
  commits, which a squash merge would otherwise replay. Force-push as
  above.
- After you change a lower PR, rebase the PRs above it onto it:
  `git rebase --update-refs --onto <lower branch> <its old head SHA> <top branch>`.
  `--update-refs` moves the branches between the two as well, except one
  checked out in another worktree, which you rebase from that worktree.
  Then force-push each branch that moved, one at a time, as above.

## Changesets

- A changeset answers two questions for someone reading the changelog:
  should I upgrade to this version, and if I do, what should I look out
  for?
- Focus on what the change is and what it means in practice. Explaining the
  previous behavior is rarely helpful; minimize it or leave it out.

## Dependency upgrades

To pick up the latest in-range versions, regenerate `bun.lock` (delete it
and run `bun install --lockfile-only`, which leaves `node_modules` and the
git hooks alone), then split the result into one commit per direct
dependency (plus the transitive entries only it pulls in):

```bash
bun run lockfile:commits            # dry run: prints the plan, changes nothing
bun run lockfile:commits --commit   # creates the commits
```

- Review the plan first. Entries pulled in by several changed dependencies
  (e.g. `ws`, `magic-string`) are listed under "Warnings" and go to the
  owner with the largest commit; move one with
  `--assign <key>=<dependency>`. Combine commits with `--merge <a>,<b>`.
- A warning that a commit “leaves a new mismatch” names a package that
  wants another changed one at a version only the other’s commit brings.
  The usual case is two packages of one family that pin the same exact
  version of a shared dependency; `--merge` the two to clear it.
- A regeneration can lower a version as well as raise it (a release pulled
  from the registry, say). A commit of downgrades alone is titled
  “Downgrade”, and every entry that goes down, a transitive one inside a
  bump’s commit included, is listed under “Warnings”.
- Entries that changed only in `libc` or `hasInstallScript` go in one
  commit of their own. Bun 1.4.0–1.4.3 (Dependabot’s included) drops both
  fields when it writes the lockfile, and a regeneration with Bun 1.4.4 or
  later brings them back at versions that didn’t change.
- `bun.lock` must be the only modified file. If its `workspaces` section
  changed (`package.json` edits, workspace version bumps), commit that
  separately first; the script refuses to run otherwise.
- The script replays the groups on top of `HEAD` and aborts without
  committing unless the result is byte-identical to the regenerated
  lockfile. It also reorders commits to avoid intermediate dependency
  mismatches and warns if it can't.
- Afterwards install the new lockfile with `bun install --frozen-lockfile`
  and run the full validation above. Major version jumps (e.g. a `vitest`
  or `vite` major) deserve the full test run, not just the install.
- In a sandboxed agent shell, committing writes `.git`, so the script needs
  an unsandboxed terminal. Use `git -c color.ui=never` when filtering diff
  output with `grep`/`sed`, since color codes break line-prefix matches.

## Bumping oxc-transform-react

`@acusti/vite-plugin-react-compiler` pins an exact oxc-transform-react, and
its README promises that each release is vetted before a plugin release
ships it. For each bump:

1. **Triage upstream.** List the oxc-project/oxc commits between the two
   `crates_v*` tags that touch `crates/oxc_react_compiler` or
   `napi/transform-react`, plus `fix` commits in the shared crates (parser,
   semantic, transformer, codegen). Diff the bindings’ `index.d.ts` too.
2. **Compare corpora.** Compile every JS/TS file in this repo, in
   `node_modules` and in Outlyne (`outlyne/outlyne`, the production app
   using the plugin, with its own plugin options) with the old and new
   bindings. Use the plugin’s `transform()` options plus
   `reportDiagnostics: true`, in default mode and `compilationMode: 'all'`.
    - Compare code, diagnostics, `fatal`, and whether each file imports
      `react/compiler-runtime`, and attribute every change to an upstream
      commit.
    - Give a dependency file an id outside `node_modules`, which the
      compiler skips.
    - Run each version in its own child process: a native panic aborts it.
3. **Check behavior at runtime.** Render each fix’s input and each newly
   skipped shape in sequence (React 19 on happy-dom) four ways: uncompiled,
   compiled by each version, and compiled by
   babel-plugin-react-compiler@1.0.0. The uncompiled pass has to set
   `reactCompiler: false`, since `transform()` compiles by default.
4. **Pin what matters** in the plugin’s `src/upstream.test.ts`, one commit
   per test.
    - Pin fixes whose shapes are plausible in real code (look for instances
      in the corpora) and every crash, since a panic takes down the dev
      server.
    - Prove each pin fails against the old bindings and passes against the
      new, with a throwaway Vitest config that aliases
      `oxc-transform-react` to an install of the old version.
    - Promote any `it.fails` the bump fixes to a plain test.
5. **Decide.** Skip a release whose regressions (code it newly skips or
   fails without reason, which `panicThreshold` turns into build failures)
   outweigh its fixes, and wait for the one that fixes them. A regression
   that ships anyway gets an `it.fails`, an upstream issue and a changeset
   paragraph.
6. **Write the changeset** for users of the last plugin release: describe
   the change from the bindings version that release shipped, not from a
   skipped one.

## Pull Request Reviews

- Treat PR review comments as an issue tracker: reply on each actionable
  comment's own thread, documenting how it was addressed — the change that
  was made (a commit reference is helpful), or the rationale if we're not
  making one. A run of similar nits — a dozen comment rewordings, say — can
  be answered once in a PR-level comment naming them.
- Commit hashes referenced in these replies can drift after a rebase.
  That’s fine — don’t spend time keeping past replies’ commit references in
  sync.

## Known caveat

- In sandboxed or network-restricted environments,
  `packages/post/src/index.test.ts` has 2 tests that may fail because they
  depend on `countries.trevorblades.com`; treat those as expected external
  failures unless the task is about that integration
