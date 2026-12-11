import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import styleSheets from '@acusti/sheets/vite';
import reactCompiler from '@acusti/vite-plugin-react-compiler';
import svgReact from '@acusti/vite-plugin-svg-react';
import { transform } from 'oxc-transform-react';
import { defineConfig, runnerImport } from 'vite';

import { assertInstallMatchesLockfile } from '../../scripts/assert-install-matches-lockfile.mjs';
import { compilerOptions } from '../../vite.config.base.js';
import { enforceBudget } from './scripts/budget.mjs';
import { getChunkFiles, getModulePreloads } from './scripts/manifest.mjs';
import { createCardRenderer } from './scripts/og.mjs';
import { parseReadmeUsage } from './scripts/readme-usage.mjs';
import siteBuild, { CODE_EDITOR_CHUNK, LEZER_CHUNK } from './scripts/site-build.mjs';
import svgReactBrowser from './scripts/svg-react-browser.mjs';

const root = dirname(fileURLToPath(import.meta.url));

// The modules only the code editors load: none may be one the entry imports,
// or every page would load the editor’s chunk. Lezer’s XML and CSS parsers
// are left to the SVG playground’s visitor chunk, the one that uses them.
const CODE_EDITOR_MODULES =
    /(?:^|[\\/:])(?:node_modules[\\/](?:@codemirror|@lezer[\\/](?!css[\\/]|xml[\\/])[^\\/]+|@marijn|@oxc-transform-react|crelt|style-mod|w3c-keyname)[\\/]|src[\\/]live[\\/](?:CodeEditor\.tsx|compiler\.ts|live\.css|useCompiled\.ts))/;

// what the code editors share with the SVG playground’s visitor chunk, which
// highlights a generated module as the editors highlight code: in a chunk
// of its own, so that neither loads the other
const LEZER_MODULES =
    /(?:^|[\\/:])(?:node_modules[\\/]@lezer[\\/](?:common|highlight|javascript|lr)[\\/]|src[\\/]live[\\/]highlight\.ts)/;

// as vite.config.base.js does for every other package: a test run against an
// install that lags bun.lock stops here
if (process.env.VITEST) {
    assertInstallMatchesLockfile(join(root, '../..'));
}
const clientDirectory = join(root, 'dist/client');
const serverDirectory = join(root, 'dist/server');
const CLIENT_ENTRY = 'src/entry-client.tsx';
const WORKSPACE_DEPENDENCIES = 'virtual:workspace-dependencies';
const COMPILED_SOURCES = 'virtual:compiled-sources';

// Exports the dependency names of every workspace package by name (its
// `dependencies`, and its required `peerDependencies`), so the catalog can
// derive what each package is built on without bundling the rest of each
// manifest
function workspaceDependencies() {
    const resolvedId = `\0${WORKSPACE_DEPENDENCIES}`;
    return {
        async load(id) {
            if (id !== resolvedId) return null;
            const packagesDirectory = join(root, '..');
            const manifestsByName = {};
            for (const entry of await readdir(packagesDirectory)) {
                const file = join(packagesDirectory, entry, 'package.json');
                let text;
                try {
                    text = await readFile(file, 'utf8');
                } catch (error) {
                    // an entry that isn’t a workspace package
                    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') continue;
                    throw error;
                }
                this.addWatchFile(file);
                const manifest = JSON.parse(text);
                const optional = manifest.peerDependenciesMeta ?? {};
                manifestsByName[manifest.name] = {
                    dependencies: Object.keys(manifest.dependencies ?? {}),
                    peerDependencies: Object.keys(manifest.peerDependencies ?? {}).filter(
                        (name) => optional[name]?.optional !== true,
                    ),
                };
            }
            return `export default ${JSON.stringify(manifestsByName)};`;
        },
        name: 'uikit-site:workspace-dependencies',
        resolveId(source) {
            return source === WORKSPACE_DEPENDENCIES ? resolvedId : null;
        },
    };
}

// Extracts each workspace package’s Quick Start and Key Props/Options/Exports
// from its README.md, one virtual module per slug so each package page loads
// only its own usage chunk instead of all thirteen
const PACKAGE_USAGE_PREFIX = 'virtual:package-usage/';

/** @returns {import('vite').Plugin} */
function packageUsage() {
    const resolvedPrefix = `\0${PACKAGE_USAGE_PREFIX}`;
    return {
        async load(id) {
            if (!id.startsWith(resolvedPrefix)) return null;
            const slug = id.slice(resolvedPrefix.length);
            const file = join(root, '..', slug, 'README.md');
            this.addWatchFile(file);
            const markdown = await readFile(file, 'utf8');
            const usage = parseReadmeUsage(
                markdown,
                `https://github.com/acusti/uikit/tree/main/packages/${slug}`,
            );
            // drop raw `code` strings: the UI renders only pre-highlighted `segments`
            const data = {
                ...usage,
                blocks: usage.blocks.map((block) =>
                    block.kind === 'code'
                        ? {
                              kind: block.kind,
                              language: block.language,
                              segments: block.segments,
                          }
                        : block,
                ),
            };
            return [
                "import { createElement } from 'react';",
                "import PackageUsageView from '/src/usage/PackageUsage.tsx';",
                `const usage = ${JSON.stringify(data)};`,
                'export default function PackageUsage() {',
                '    return createElement(PackageUsageView, { usage });',
                '}',
            ].join('\n');
        },
        name: 'uikit-site:package-usage',
        resolveId(source) {
            return source.startsWith(PACKAGE_USAGE_PREFIX) ? `\0${source}` : null;
        },
    };
}

// Renders every route the server entry lists to a static HTML file in the
// client build, which is all the site deploys, and returns the pages with
// the manifest they were built from
async function prerenderRoutes() {
    const manifest = JSON.parse(
        await readFile(join(clientDirectory, '.vite/manifest.json'), 'utf8'),
    );
    const entry = manifest[CLIENT_ENTRY];
    const bootstrapModules = [`/${entry.file}`];
    // the chunks the entry imports statically, to preload with it
    const preloads = getChunkFiles(manifest, CLIENT_ENTRY)
        .slice(1)
        .map((file) => `/${file}`);
    const modulePreloads = getModulePreloads(manifest, CLIENT_ENTRY);

    const { getOGImages, getRoutePaths, NOT_FOUND_PATH, render } = await import(
        pathToFileURL(join(serverDirectory, 'entry-server.js')).href
    );

    const pages = [];
    for (const routePath of [...getRoutePaths(), NOT_FOUND_PATH]) {
        const html = await render(routePath, {
            bootstrapModules,
            modulePreloads,
            preloads,
        });
        pages.push({ html, path: routePath });
        const file =
            routePath === NOT_FOUND_PATH
                ? join(clientDirectory, '404.html')
                : join(clientDirectory, routePath, 'index.html');
        await mkdir(dirname(file), { recursive: true });
        await writeFile(file, html);
    }
    // each page’s link-preview image
    const renderCard = createCardRenderer();
    for (const { card, path } of getOGImages()) {
        const file = join(clientDirectory, path);
        await mkdir(dirname(file), { recursive: true });
        await writeFile(file, renderCard(card));
    }
    // the server build exists only to prerender; nothing serves it
    await rm(serverDirectory, { force: true, recursive: true });

    return { manifest, pages };
}

// What the Compiled tab compiles with, and the build too: the options this
// config passes the plugin, plus its diagnostics, so the tab can say why a
// component was skipped (the code is byte-identical either way)
const compilerTransformOptions = {
    jsx: 'preserve',
    reactCompiler: { ...compilerOptions, reportDiagnostics: true },
};

// Exports what the plugin emits for each source the site ships
// (src/live/sources.ts), with its diagnostics and highlighted (and, for the
// compiler demo’s examples, the source highlighted too), keyed by source
// text: a page can show compiled code without the compiler, and the
// Compiled tab needs the WASM worker only for code the visitor changed. It
// uses the native build of the bindings the worker runs as WASM, whose
// output is byte-identical.
function compiledSources() {
    const resolvedId = `\0${COMPILED_SOURCES}`;
    // shared by the client and SSR builds, so each source compiles once, and
    // dropped when a file it was made from changes (in dev)
    let compiling;
    let dependencies = new Set();

    async function compileSources() {
        // imported here, not by this config, so a run that never builds
        // this module doesn’t need the registry’s packages built; a runner
        // of its own, since these import TSX and the kit’s dist
        const [sources, highlighter] = await Promise.all([
            runnerImport('/src/live/sources.ts', { configFile: false, root }),
            runnerImport('/src/live/highlight.ts', { configFile: false, root }),
        ]);
        const { getExampleSources, getShippedSources } = sources.module;
        const { highlight } = highlighter.module;
        // the compiler demo shows its examples as written too
        const examples = new Set(getExampleSources());
        const compiled = {};
        for (const source of getShippedSources()) {
            const { code, errors, fatal } = await transform(
                'Example.tsx',
                source,
                compilerTransformOptions,
            );
            compiled[source] = {
                code,
                errors,
                fatal,
                highlighted: fatal ? [] : highlight(code),
                ...(examples.has(source) ? { sourceHighlighted: highlight(source) } : {}),
            };
        }
        return {
            code: `export default ${JSON.stringify(compiled)};`,
            dependencies: new Set([...sources.dependencies, ...highlighter.dependencies]),
        };
    }

    return {
        async load(id) {
            if (id !== resolvedId) return null;
            compiling ??= compileSources();
            const result = await compiling;
            dependencies = result.dependencies;
            for (const file of dependencies) this.addWatchFile(file);
            return result.code;
        },
        name: 'uikit-site:compiled-sources',
        resolveId(source) {
            return source === COMPILED_SOURCES ? resolvedId : null;
        },
        watchChange(id) {
            if (dependencies.has(id)) compiling = undefined;
        },
    };
}

export default defineConfig({
    builder: {
        async buildApp(builder) {
            await builder.build(builder.environments.client);
            await builder.build(builder.environments.ssr);
            const { manifest, pages } = await prerenderRoutes();
            await enforceBudget({
                clientDirectory,
                entryKey: CLIENT_ENTRY,
                manifest,
                pages,
            });
        },
    },
    environments: {
        client: {
            build: {
                manifest: true,
                outDir: 'dist/client',
                rolldownOptions: {
                    input: CLIENT_ENTRY,
                    output: {
                        // what the live Playground and the compiler demo’s
                        // editor share (CodeMirror, the code editor and the
                        // compiler’s client), in a chunk named for what it
                        // holds, and the Lezer modules they share with the
                        // SVG playground, in one of their own
                        codeSplitting: {
                            groups: [
                                // the higher priority, so the modules it
                                // shares with the editors leave theirs
                                { name: LEZER_CHUNK, priority: 2, test: LEZER_MODULES },
                                {
                                    name: CODE_EDITOR_CHUNK,
                                    priority: 1,
                                    test: CODE_EDITOR_MODULES,
                                },
                            ],
                            // only those modules: React and the rest the
                            // entry loads stay where they were
                            includeDependenciesRecursively: false,
                        },
                    },
                },
            },
        },
        ssr: {
            build: {
                outDir: 'dist/server',
                rolldownOptions: { input: 'src/entry-server.tsx' },
            },
        },
    },
    define: {
        // the year of the build, for demos that name a date to come: the
        // prerendered page and the client bundle are built together, so
        // they agree
        __BUILD_YEAR__: JSON.stringify(new Date().getFullYear()),
        __COMPILER_TRANSFORM_OPTIONS__: JSON.stringify(compilerTransformOptions),
        // Netlify’s build variables: a deploy preview or branch deploy names its
        // own URL, so its pages preview with the images it drew
        __SITE_URL__: JSON.stringify(
            (process.env.CONTEXT === 'deploy-preview' ||
                process.env.CONTEXT === 'branch-deploy') &&
                process.env.DEPLOY_PRIME_URL
                ? process.env.DEPLOY_PRIME_URL
                : 'https://uikit.acusti.ca',
        ),
    },
    oxc: { jsx: { runtime: 'automatic' } },
    plugins: [
        // the workspace packages arrive already compiled, from their dist
        reactCompiler({
            compiler: compilerOptions,
            exclude: /[/\\](?:dist|node_modules)[/\\]/,
        }),
        svgReact(),
        styleSheets({ stripClientCSS: true }),
        workspaceDependencies(),
        packageUsage(),
        compiledSources(),
        siteBuild({ root }),
        svgReactBrowser({ root }),
    ],
    // a worker is bundled on its own, with only these plugins
    worker: { format: 'es', plugins: () => [svgReactBrowser({ root })] },
    test: {
        name: '@acusti/uikit-site',
        // the Popover API polyfill the other packages’ DOM tests use
        setupFiles: [join(root, '../../vitest.setup.js')],
    },
});
