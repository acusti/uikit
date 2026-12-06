import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import styleSheets from '@acusti/styling/vite';
import reactCompiler from '@acusti/vite-plugin-react-compiler';
import svgReact from '@acusti/vite-plugin-svg-react';
import { defineConfig } from 'vite';

import { assertInstallMatchesLockfile } from '../../scripts/assert-install-matches-lockfile.mjs';
import { compilerOptions } from '../../vite.config.base.js';

const root = dirname(fileURLToPath(import.meta.url));

// as vite.config.base.js does for every other package: a test run against an
// install that lags bun.lock stops here
if (process.env.VITEST) {
    assertInstallMatchesLockfile(join(root, '../..'));
}
const clientDirectory = join(root, 'dist/client');
const serverDirectory = join(root, 'dist/server');
const CLIENT_ENTRY = 'src/entry-client.tsx';
const WORKSPACE_DEPENDENCIES = 'virtual:workspace-dependencies';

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

// Renders every route the server entry lists to a static HTML file in the
// client build, which is all the site deploys
async function prerenderRoutes() {
    const manifest = JSON.parse(
        await readFile(join(clientDirectory, '.vite/manifest.json'), 'utf8'),
    );
    const entry = manifest[CLIENT_ENTRY];
    const bootstrapModules = [`/${entry.file}`];
    // the chunks the entry imports statically, to preload with it
    const preloads = [];
    const queue = [...(entry.imports ?? [])];
    while (queue.length > 0) {
        const chunk = manifest[queue.shift()];
        const href = `/${chunk.file}`;
        if (preloads.includes(href)) continue;
        preloads.push(href);
        queue.push(...(chunk.imports ?? []));
    }

    const { getRoutePaths, NOT_FOUND_PATH, render } = await import(
        pathToFileURL(join(serverDirectory, 'entry-server.js')).href
    );

    for (const routePath of [...getRoutePaths(), NOT_FOUND_PATH]) {
        const html = await render(routePath, { bootstrapModules, preloads });
        const file =
            routePath === NOT_FOUND_PATH
                ? join(clientDirectory, '404.html')
                : join(clientDirectory, routePath, 'index.html');
        await mkdir(dirname(file), { recursive: true });
        await writeFile(file, html);
    }
    // the server build exists only to prerender; nothing serves it
    await rm(serverDirectory, { force: true, recursive: true });
}

export default defineConfig({
    builder: {
        async buildApp(builder) {
            await builder.build(builder.environments.client);
            await builder.build(builder.environments.ssr);
            await prerenderRoutes();
        },
    },
    environments: {
        client: {
            build: {
                manifest: true,
                outDir: 'dist/client',
                rolldownOptions: { input: CLIENT_ENTRY },
            },
        },
        ssr: {
            build: {
                outDir: 'dist/server',
                rolldownOptions: { input: 'src/entry-server.tsx' },
            },
        },
    },
    // the year of the build, for demos that name a date to come: the
    // prerendered page and the client bundle are built together, so they agree
    define: { __BUILD_YEAR__: JSON.stringify(new Date().getFullYear()) },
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
    ],
    test: {
        name: '@acusti/uikit-site',
        // the Popover API polyfill the other packages’ DOM tests use
        setupFiles: [join(root, '../../vitest.setup.js')],
    },
});
