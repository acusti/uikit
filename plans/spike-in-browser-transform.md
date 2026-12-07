# Spike S1: TSX transform and React Compiler in the browser

Spike for “2. Live code editing” in `plans/showcase-site.md` (added in
#597). Every number below was measured (timings in headless Chromium, sizes
with zlib on the built files, the native row in Node) or read from the
published packages. None comes from documentation or from memory.

## Recommendation

- **Editor transform: sucrase.** 37 KiB brotli, 14 ms init, 1–5 ms per
  transform for files up to 1,900 lines. Its `imports` transform turns
  `import` statements into `require()` calls. To inject the scope, the site
  passes a `require` that looks each specifier up in a fixed map (`react`,
  `react/jsx-runtime`, every `@acusti/*` package, the Stage API) and throws
  for anything else, then runs the code with
  `new Function('require', 'exports', code)`. This only scopes imports. It
  isn’t a sandbox. That’s acceptable because the brief only runs code the
  visitor typed in their own page, and share links never carry code. If
  sharing code is added later, it runs in a sandboxed iframe. Load it with
  a dynamic `import()` the first time an editor gets focus, and prefetch it
  when the browser is idle after first paint. oxc’s WASM build works and is
  about as fast per transform, but it’s 890 KiB brotli (24× the size) for
  no gain a visitor would notice, and it only emits ESM, so imports would
  need rewriting separately.
- **“Compiled” tab: live, with `@oxc-transform-react/binding-wasm32-wasip1`
  in a module Web Worker, on top of output pre-compiled at build time.**
    - The WASM build of the exact bindings the plugin pins (0.158.0) runs
      in Chromium, and its output was **byte-identical** to the native Node
      bindings for every sample.
    - Cost: 1,068 KiB brotli (4.59 MiB raw: the 4.36 MiB `.wasm`, 230 KiB
      of runtime JS and an 8 KiB loader). About 50 ms to instantiate, and
      2–120 ms per compile depending on file size.
    - Pre-compile at build time with the real plugin every source the site
      ships (each demo’s default code, and the Toolchain section’s
      before/after examples), and key that output by the source text, not
      by demo. The brief puts the tab on “the code being edited”, which is
      code mode, and “Edit code” forks from the current spec, so a visitor
      who changed props first lands on a source that was never
      pre-compiled. The rule: when the Compiled tab is visible and its
      source has no pre-compiled entry, start the worker (download and
      compile) and compile it, then recompile on edit, debounced, while the
      tab stays visible.
    - Pass `reactCompiler: { ...pluginOptions, reportDiagnostics: true }`
      in the tab. Without it, a component the compiler skips comes back
      unchanged with an empty `errors`, so the tab can’t say why. With it,
      0.158.0 returns the reason (for a conditional `useState`: “Hooks must
      always be called in a consistent order and may not be called
      conditionally”), and the code is byte-identical either way, so
      build-time output made with the plugin’s own options still matches.
      “Why wasn’t this memoized?” is a Toolchain demo in its own right.
    - Use the non-threaded `wasm32-wasip1` build, not the threaded
      `wasm32-wasi` one: it needs no cross-origin isolation, and threads
      don’t speed up `transformSync`.
- **Don’t use babel-plugin-react-compiler with `@babel/standalone`.** It
  runs, but only after nine Node shims and an option (finding 5). It’s 3–8×
  slower than oxc per compile, and its output isn’t what the plugin emits.
  A Compiled tab is only a good Toolchain demo if it shows the plugin’s
  real output.

Neither choice puts anything on the critical path. No transform code runs
or instantiates until the visitor focuses an editor or opens the Compiled
tab. The optional prefetches below only download it, at idle priority.

## Results

Environment: Chromium 158.0.8127.88 (Playwright, headless), 4-core Xeon at
2.3 GHz, Vite 8.4.1 production build, served from localhost. Each candidate
ran in a fresh browser context (no HTTP or code cache), 5 runs, and medians
are reported.

### Download size

Bytes the page fetched when each candidate loaded. gzip -9 and brotli
(default quality 11) were measured on the built files.

| Candidate                                                     | Raw      | gzip     | brotli    | Files (raw)                                      |
| ------------------------------------------------------------- | -------- | -------- | --------- | ------------------------------------------------ |
| sucrase 3.35.1                                                | 195 KiB  | 44 KiB   | 37 KiB    | 1 JS chunk                                       |
| oxc-transform 0.161.0, `wasm32-wasip1`                        | 4.03 MiB | 1.33 MiB | 890 KiB   | 3.80 MiB wasm + 230 KiB runtime + 8 KiB loader   |
| oxc-transform 0.161.0, `wasm32-wasi` (threads)                | 4.05 MiB | 1.34 MiB | 898 KiB   | same, plus a worker per thread                   |
| oxc-transform-react 0.158.0, `wasm32-wasip1`                  | 4.59 MiB | 1.54 MiB | 1,068 KiB | 4.36 MiB wasm + 230 KiB runtime + 8 KiB loader   |
| oxc-transform-react 0.158.0, `wasm32-wasi`                    | 4.62 MiB | 1.55 MiB | 1,076 KiB | same, plus a worker per thread                   |
| @babel/standalone 7.29.17 + babel-plugin-react-compiler 1.0.0 | 4.87 MiB | 1.13 MiB | 783 KiB   | 2.87 MiB Babel + 2.00 MiB compiler plugin bundle |

Sizes are in KiB and MiB (1,024 and 1,048,576 bytes), so they match `ls -l`
divided accordingly, not npm’s decimal units. For example the React
Compiler `.wasm` is 4,572,164 bytes.

At 10 Mbps the brotli sizes download in about 0.03 s (sucrase), 0.73 s
(oxc), 0.87 s (oxc-transform-react) and 0.64 s (Babel). Since the `.wasm`
is most of each oxc payload, the host has to serve `application/wasm`
compressed. Check the host does, or upload precompressed files.

### Init and transform time

“Init” runs from the dynamic `import()` to a callable transform, which
includes fetching and compiling the WASM. “First” is the first call on each
sample (in order), and “median” is the median of the next 20. All times are
in ms.

Samples: a 22-line demo (`Demo.tsx`, the kind of code a visitor would
write) and three real components from this repo: `Menubar.tsx` (271 lines),
`InputText.tsx` (554) and `Dropdown.tsx` (1,887).

**TS + JSX → JS (editor transform)**, options
`jsx: { runtime: 'automatic' }` for oxc and
`transforms: ['typescript', 'jsx', 'imports'], jsxRuntime: 'automatic', production: true`
for sucrase (the runtime configuration above):

| Candidate                         | Init | Demo first / median | Menubar | InputText | Dropdown |
| --------------------------------- | ---- | ------------------- | ------- | --------- | -------- |
| sucrase                           | 14   | 9.9 / 0.8           | 2.1     | 1.8       | 4.5      |
| oxc-transform wasip1              | 54   | 16.9 / 0.2          | 1.0     | 1.3       | 3.4      |
| oxc-transform wasi (threads)      | 62   | 22.0 / 0.26         | 1.15    | 1.28      | 3.29     |
| oxc-transform-react, compiler off | 54   | 14.2 / 0.2          | 1.0     | 1.0       | 2.4      |
| _4× CPU throttle:_ sucrase        | 29   | 34.7 / 2.1          | 6.5     | 5.9       | 20.1     |
| _4× CPU throttle:_ oxc wasip1     | 189  | 105.3 / 1.0         | 3.4     | 3.4       | 8.1      |

At demo sizes both are well under a frame, even throttled.

**React Compiler (Compiled tab)**, with the plugin’s options
(`jsx: 'preserve', reactCompiler: {}`) for oxc and
`presets: ['typescript']`, `plugins: [[compiler, {}]]` for Babel:

| Candidate                          | Init | Demo first / median | Menubar | InputText | Dropdown |
| ---------------------------------- | ---- | ------------------- | ------- | --------- | -------- |
| oxc-transform-react wasip1         | 57   | 62.5 / 2.1          | 9.9     | 26.7      | 90.8     |
| oxc-transform-react wasi (threads) | 63   | 73.0 / 2.5          | 14.3    | 28.8      | 159.7    |
| Babel standalone + compiler        | 194  | 82.3 / 16.8         | 74.4    | 80.9      | 410.4    |
| _4× CPU throttle:_ oxc wasip1      | 310  | 339.9 / 11.1        | 30.6    | 75.6      | 473.3    |
| _4× CPU throttle:_ Babel           | 563  | 389.3 / 72.1        | 226.5   | 396.1     | 1517.7   |
| _native Node bindings, median_     | –    | – / 0.5             | 2.7     | 11.0      | 90.6     |

The compiler’s WASM build is close to native on large files (Dropdown: 91
ms vs 91 ms) and 2.4–4.2× slower on smaller ones. Even so, a demo-sized
compile takes 2–11 ms once warm. Babel is 3–8× slower than oxc wasip1 per
compile (3.0–8.0× unthrottled, 3.2–7.4× throttled).

**In a module worker** (the recommended shape; see the snippet below),
`createInstance(WebAssembly.compileStreaming(fetch(wasmUrl)))`, 3 runs:

- Worker ready (fetch + streaming compile + instantiate): 47–56 ms.
- **First result: 120–148 ms after `new Worker()`**, for Demo.tsx. That’s
  the figure a visitor sees when the tab first needs the worker: the
  instance’s first compile is slow (70–90 ms here, 62.5 ms on the main
  thread above) while the engine tiers the code up.
- After that first compile, each sample’s first call (“cold”) and the
  median of its next 10 (“warm”): Demo 3 / 2–3, Menubar 25–34 / 9–17,
  InputText 64–103 / 36–43, Dropdown 160–216 / 92–120.
- Wasm memory: 64 MiB at start, 93 MiB after Dropdown.

### Output parity

For all four samples, the browser output of every oxc build was compared
with the native bindings at the same version and options. All of them were
**byte-identical**: oxc-transform wasip1 and wasi against native
oxc-transform 0.161.0, and oxc-transform-react wasip1 and wasi, with the
compiler on and off, against native oxc-transform-react 0.158.0 (the
version `@acusti/vite-plugin-react-compiler` pins). Babel memoized the same
components (one `_c()` cache in each of Demo, Menubar and InputText, four
in Dropdown), but its code differs, as expected from a different
implementation.

## Findings to carry into the implementation

1. **Both oxc packages publish two WASM builds.** `wasm32-wasi` is threaded
   and uses a `SharedArrayBuffer`, so the page has to be cross-origin
   isolated (COOP/COEP). It also starts with a 250 MiB shared memory and a
   worker pool. `wasm32-wasip1` has no threads, needs no headers and was
   never meaningfully slower (the threaded build was ahead by at most 0.1
   ms, on two editor samples, and behind by up to 69 ms on the compiler).
   Use wasip1. Requiring COEP would also block any third-party embed the
   site might want.
2. **The site needs the binding package as a direct dependency.**
   `oxc-transform-react` ships the wasip1 `.wasm` itself (`./wasm` export,
   byte-identical to the binding package’s), but its `browser` and
   `./workerd` entries only re-export
   `@oxc-transform-react/binding-wasm32-wasip1`. That package isn’t a
   dependency or optional dependency of `oxc-transform-react`, and the same
   is true of `oxc-transform`. So the site has to depend on
   `@oxc-transform-react/binding-wasm32-wasip1` directly, pinned to the
   **same exact version** as the plugin’s `oxc-transform-react`. Otherwise
   the Compiled tab stops showing what the plugin emits. Finding 4’s test
   guards the pin.
3. **Use the deferred entry (`/workerd`), not the default browser entry.**
   The default entry fetches the `.wasm` from top-level `await` on import
   and allocates `initial: 4000` pages (250 MiB) of memory up front. The
   deferred entry takes a module or a `compileStreaming` promise and
   allocates 1024 pages (64 MiB) by default, just above the module’s
   982-page minimum. `instantiate(moduleOrPromise)` resolves straight to
   the binding; `createInstance()` also exposes `memory` and `dispose()`.
4. **emnapi version split.** The bindings depend on `@emnapi/core` and
   `@emnapi/runtime` `2.0.0-alpha.6`, but `@napi-rs/wasm-runtime@1.2.7`
   declares a peer range of `^1.7.1 || 2.0.0-beta.2 || 2.0.0-beta.3`. With
   npm, that installed a hoisted 1.11.3 for the runtime, and every oxc WASM
   build failed at init with `this.bridge.setLastError is not a function`.
   Bun installed a single 2.0.0-alpha.6 in a clean project. This
   workspace’s `bun.lock` (Bun 1.4.5) already hoists `@emnapi/core`
   2.0.0-beta.2 and `@napi-rs/wasm-runtime` 1.2.6, through rolldown’s WASM
   binding, plus 1.9.2 and 1.11.0 for oxc-parser’s and oxc-resolver’s.
   Adding the binding to a probe workspace in a scratch copy of the repo,
   with Bun 1.4.4, recorded a second `@emnapi/core` (2.0.0-beta.2) for the
   runtime’s peer range, but the isolated linker linked alpha.6 for both
   the binding and its `@napi-rs/wasm-runtime@1.2.7`, and the binding
   initialised. The real install may resolve differently, which is why it
   needs a test. A root `overrides` would be the wrong fix: it would also
   force rolldown’s, oxc-parser’s and oxc-resolver’s WASM bindings onto
   alpha.6. Guard the resolution, and finding 2’s pin, with a Vitest test
   in the site:
    - assert that the binding’s `package.json` version equals the plugin’s
      `oxc-transform-react` pin;
    - run one `transformSync` through `/workerd` (it runs in Node) and
      assert that it matches the native output for a fixture.

    To see by hand which copy the runtime resolves, `bun why @emnapi/core`
    lists `peer @napi-rs/wasm-runtime@1.2.7` under the version it got.

5. **Babel needs shims.** babel-plugin-react-compiler 1.0.0’s `dist` is a
   Node bundle. Running it in Chromium took nine shims
   (`globalThis.process` with `env`, `argv` and `stderr.fd`;
   `globalThis.global`; `path-browserify`; and stubs for `util`, `os`,
   `tty`, `crypto`, `buffer` and `fs`) plus `enableReanimatedCheck: false`,
   because the plugin otherwise calls
   `require.resolve('react-native-reanimated')`. It targets Babel 7, so it
   was tested with `@babel/standalone@7`, not 8.
6. **sucrase limits.** It strips types without checking them and doesn’t
   implement every TS feature. That’s acceptable for demo code. Releases
   are infrequent (3.35.0 in December 2023, 3.35.1 in November 2025). The
   oxc wasip1 build is the fallback if that becomes a problem, at 890 KiB
   brotli. It isn’t drop-in: it only emits ESM, so the site would also need
   to rewrite imports into `require()` calls itself.
7. **Compile in a worker.** A compile of a large file takes 90–120 ms warm,
   and 470 ms with the 4× CPU throttle, so running it on the main thread
   would drop frames while the visitor types. The sucrase transform is
   cheap enough for the main thread.
8. **A compiler panic throws in the browser.** The native bindings abort
   the process on a Rust panic. The WASM build prints the panic and
   `transformSync` throws `RuntimeError: unreachable`. Reproduced with
   0.157.0 on the `élanRef` input that `upstream.test.ts` pins (fixed in
   0.158.0). The same instance compiled valid input afterwards, but Rust’s
   state after a trap isn’t something to rely on. Visitors type
   half-finished code, so the worker has to catch this, report it, and
   start a fresh instance (see the snippet below).
9. **Content Security Policy.** If the site ever sends a CSP header (from
   Netlify `_headers`, say), the editor’s `new Function` needs
   `'unsafe-eval'`, and the worker’s `WebAssembly.compileStreaming` needs
   `'wasm-unsafe-eval'` in the policy on the worker script’s own response.

## Loading strategy

| Asset                                      | Brotli                                                          | When it loads                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------ | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Pre-compiled Compiled-tab output           | 0.7 KiB for the 22-line demo (2.2 KiB for the 271-line Menubar) | With the demo, as a string generated at build time by the real plugin, keyed by source                                                                                                                                                                                                                                                                 |
| CodeMirror + sucrase                       | 37 KiB for sucrase                                              | `import()` on the first editor focus. Prefetch with `requestIdleCallback` after load                                                                                                                                                                                                                                                                   |
| Compiler worker + oxc-transform-react wasm | 1,068 KiB                                                       | When the Compiled tab is visible and its source wasn’t pre-compiled. To start early, `<link rel="prefetch">` it when the visitor points at or focuses the Compiled tab while the editor holds a source with no pre-compiled entry, so one who edits without pointing at or focusing the tab, or does so only on the forked example, never downloads it |

Serve the `.wasm` from a content-hashed URL with
`Cache-Control: immutable`, so the second visit pays at most the ~50 ms
compile. Chromium also caches compiled code for streamed modules.

The pre-compiled sizes are the brotli size of 0.158.0’s output for those
samples. Larger demos grow roughly with their source (10 KiB for the
1,887-line Dropdown).

The worker shape the measurements used, with the error path finding 8 calls
for added:

```js
// compiler.worker.js
import { createInstance } from '@oxc-transform-react/binding-wasm32-wasip1/workerd';
import wasmUrl from '@oxc-transform-react/binding-wasm32-wasip1/wasm?url';

// compiled once; each instance gets its own memory (64 MiB by default)
const module = WebAssembly.compileStreaming(fetch(wasmUrl));
let instance = createInstance(module);

async function compile({ id, filename, source, options }) {
    let current;
    try {
        current = await instance;
        // options: the plugin's own, plus reportDiagnostics: true
        const { code, errors, fatal } = current.exports.transformSync(
            filename,
            source,
            options,
        );
        self.postMessage({ id, code, fatal, errors });
    } catch (error) {
        // a failed start (wasm fetch, CSP, emnapi mismatch) or a compiler
        // panic (RuntimeError: unreachable, Rust state undefined): report
        // it and start a fresh instance. compile never rejects, so the
        // queue below can't stall
        self.postMessage({ id, crashed: String(error) });
        instance = createInstance(module);
        if (current) await current.dispose().catch(() => {});
    }
}

// one request at a time (transformSync is synchronous anyway), so no
// request runs on an instance that a crash has already replaced. The catch
// keeps the chain alive if compile ever rejects (a malformed message)
let queue = Promise.resolve();
self.onmessage = ({ data }) => {
    queue = queue.then(() => compile(data)).catch(() => {});
};
```

## How it was measured

The harness was a throwaway Vite 8 project (not committed):

- `src/main.js` holds one async loader per candidate. Each one
  dynamic-`import()`s the package and returns `(filename, source) => code`.
  It also has `window.bench(key)`, which times the loader, then the first
  call and 20 more calls for each sample, with `performance.now()`.
- `bench.mjs` builds nothing itself. It serves the `vite build` output from
  a small Node server: plain, plus a second port with COOP/COEP for the
  threaded builds. For each candidate it opens a new Playwright context 5
  times, calls `window.bench`, and reads the resource entries the candidate
  added. It then gzips and brotli-compresses those files from `dist` to get
  the sizes. With `THROTTLE=4` it calls `Emulation.setCPUThrottlingRate`
  before loading.
- `parity.mjs` runs the native bindings with the same options on the same
  samples and compares the strings with `===`.
- `worker-bench.mjs` drives the worker above: one Demo compile to get the
  first result, then for each sample one call (“cold”) and the median of 10
  more (“warm”), plus `memory.buffer.byteLength`.
- Checked in Node through `/workerd`: the panic in finding 8 (0.157.0
  binding), the `reportDiagnostics` result (0.158.0), and the snippet’s
  error path. The snippet’s `compile` and queue were run in Node on three
  queued requests (a panic, then valid code twice) in three setups.
  Normally, the panic was reported and both valid requests compiled on the
  fresh instance. With the module failing to load, all three were reported
  as `crashed`. With the crashed instance’s `dispose()` rejecting, the
  replies were the same as normally.
- Packages: oxc-transform and `@oxc-transform/binding-wasm32-wasi{,p1}`
  0.161.0, oxc-transform-react and
  `@oxc-transform-react/binding-wasm32-wasi{,p1}` 0.158.0, sucrase 3.35.1,
  @babel/standalone 7.29.17, babel-plugin-react-compiler 1.0.0, and
  `@emnapi/core` and `@emnapi/runtime` overridden to 2.0.0-alpha.6 (see
  finding 4).

Localhost numbers leave out network time. Add the download estimates above
for a real visit.
