// What the Toolchain demos show about the site’s own build, gathered while
// it builds:
//
// - virtual:svg-react-examples: the SVG playground’s examples, each as
//   written, as optimized, and as the component @acusti/vite-plugin-svg-react
//   generates for each variant of its options (src/svg/variants.ts)
// - site-stats.json, beside the client build: the CSS bytes @acusti/sheets
//   kept out of the client’s JavaScript (and proof that none of it is
//   there), the components and hooks the compiler memoized, and the SVGs
//   imported with ?react. The server build reads it as virtual:site-stats;
//   the client fetches it.
import { readFile } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

import svgReact from '@acusti/vite-plugin-svg-react';
import { parseSync, runnerImport } from 'vite';

export const STATS_FILE = 'site-stats.json';

/** the name of the chunk group that holds the code editors (vite.config.js) */
export const CODE_EDITOR_CHUNK = 'code-editor';
/**
 * the name of the chunk group that holds what the code editors share with
 * the SVG playground’s visitor chunk (vite.config.js)
 */
export const LEZER_CHUNK = 'lezer';

const SITE_STATS = 'virtual:site-stats';
const SVG_REACT_EXAMPLES = 'virtual:svg-react-examples';
// one example’s component in one variant, as the plugin builds it
const SVG_REACT_COMPONENT = `${SVG_REACT_EXAMPLES}/component`;
const COMPILER_RUNTIME = 'react/compiler-runtime';
// the prefix of the virtual ids vite-plugin-svg-react gives a ?react import
// (its internal VIRTUAL_PREFIX): change the two together
const SVG_REACT_PREFIX = '\0vite-plugin-svg-react:';

const toPosix = (path) => path.split(sep).join('/');

/**
 * What every page loads: the entry chunks, and the chunks they import
 * statically (such as the bundler’s runtime). The stats’ entryBytes counts
 * them, and a module the code-editor group takes that the entry imports
 * would put the editor’s chunk among them.
 * @param {Array<{ fileName: string, imports: Array<string>, isEntry: boolean }>} chunks
 */
export function getInitialChunks(chunks) {
    const byFileName = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
    const initial = new Set();
    const queue = chunks.filter((chunk) => chunk.isEntry);
    while (queue.length > 0) {
        const chunk = queue.shift();
        if (initial.has(chunk)) continue;
        initial.add(chunk);
        for (const fileName of chunk.imports) {
            const imported = byFileName.get(fileName);
            if (imported != null) queue.push(imported);
        }
    }
    return initial;
}

/**
 * merges unstyled token runs and replaces token class lists with indices into
 * `tokenNames` so pre-highlighted SVG examples compress well in the client bundle
 */
function compactSegments(segments, styledTokens, tokenNames, tokenIndex) {
    const compacted = [];
    for (const [text, classes] of segments) {
        const kept = classes
            .split(' ')
            .filter((name) => styledTokens.has(name))
            .join(' ');
        const last = compacted.at(-1);
        if (last != null && last[1] === kept) {
            compacted[compacted.length - 1] = [last[0] + text, kept];
        } else {
            compacted.push([text, kept]);
        }
    }
    return compacted.flatMap(([text, kept]) => {
        let index = tokenIndex.get(kept);
        if (index == null) {
            index = tokenNames.length;
            tokenNames.push(kept);
            tokenIndex.set(kept, index);
        }
        return [text, index];
    });
}

/**
 * The SVG playground’s examples, as a module: the data src/svg/
 * examples.build.ts gathers, with each variant’s component, which the
 * plugin builds in a module of its own (its options in the id), so it ships
 * as the plugin’s output. Returns the files it was made from, to watch.
 * @param {string} root
 */
async function getSVGReactExamples(root) {
    const codeCSSFile = join(root, 'src', 'code.css');
    const [{ dependencies, module }, codeCSS] = await Promise.all([
        runnerImport('/src/svg/examples.build.ts', {
            configFile: false,
            root,
        }),
        readFile(codeCSSFile, 'utf8'),
    ]);
    // derive styled tok-* classes from code.css so new token styles aren’t stripped
    const styledTokens = new Set(
        Array.from(codeCSS.matchAll(/\.(tok-[\w-]+)/g), (match) => match[1]),
    );
    const tokenNames = ['', ...styledTokens];
    const tokenIndex = new Map(tokenNames.map((name, index) => [name, index]));
    const files = new Set([...dependencies, codeCSSFile]);
    const imports = [];
    // keep each example’s deduplicated variants right beside its original and
    // optimized markup so gzip’s 32 kB window can share matches across them
    const data = module.examples.map(
        ({ file, optimized, original, path, variants, ...example }) => {
            files.add(file);
            const byCode = new Map();
            const unique = [];
            const variantMap = Object.fromEntries(
                Object.entries(variants).map(
                    ([key, { code, highlighted, variant, ...built }]) => {
                        let localIndex = byCode.get(code);
                        if (localIndex == null) {
                            localIndex = unique.length;
                            byCode.set(code, localIndex);
                            const componentIndex = imports.length;
                            const query = new URLSearchParams({
                                dimensions: String(variant.dimensions),
                                file: path,
                                icon: String(variant.icon),
                                optimize: String(variant.optimize),
                            });
                            const source = `${SVG_REACT_COMPONENT}?${query}`;
                            imports.push(
                                `import Component${componentIndex} from ${JSON.stringify(source)};`,
                            );
                            unique.push({
                                ...built,
                                Component: componentIndex,
                                highlighted: compactSegments(
                                    highlighted,
                                    styledTokens,
                                    tokenNames,
                                    tokenIndex,
                                ),
                            });
                        }
                        return [key, localIndex];
                    },
                ),
            );
            return {
                ...example,
                optimized: {
                    ...optimized,
                    highlighted: compactSegments(
                        optimized.highlighted,
                        styledTokens,
                        tokenNames,
                        tokenIndex,
                    ),
                },
                original: {
                    ...original,
                    highlighted: compactSegments(
                        original.highlighted,
                        styledTokens,
                        tokenNames,
                        tokenIndex,
                    ),
                },
                unique,
                variants: variantMap,
            };
        },
    );
    const code = [
        ...imports,
        `const components = [${imports.map((_, index) => `Component${index}`).join(', ')}];`,
        `const tokens = ${JSON.stringify(tokenNames)};`,
        'const expand = (flat) => {',
        '    const out = [];',
        '    for (let i = 0; i < flat.length; i += 2) out.push([flat[i], tokens[flat[i + 1]]]);',
        '    return out;',
        '};',
        `const examples = ${JSON.stringify(data)};`,
        'for (const example of examples) {',
        '    example.original.highlighted = expand(example.original.highlighted);',
        '    example.optimized.highlighted = expand(example.optimized.highlighted);',
        '    for (const variant of example.unique) {',
        '        variant.Component = components[variant.Component];',
        '        variant.highlighted = expand(variant.highlighted);',
        '    }',
        '    for (const [key, index] of Object.entries(example.variants)) {',
        '        example.variants[key] = example.unique[index];',
        '    }',
        '    delete example.unique;',
        '}',
        'export default examples;',
    ].join('\n');
    return { code, files };
}

/**
 * Every function the compiler memoized in a module: each one that calls
 * the compiler runtime’s cache function, by its name and whether that names
 * a component, a hook or something else
 */
export function findMemoized(code) {
    const { program } = parseSync('module.js', code);
    const locals = new Set();
    for (const node of program.body) {
        if (node.type !== 'ImportDeclaration' || node.source.value !== COMPILER_RUNTIME) {
            continue;
        }
        for (const specifier of node.specifiers) {
            if (specifier.type === 'ImportSpecifier' && specifier.imported.name === 'c') {
                locals.add(specifier.local.name);
            }
        }
    }
    if (locals.size === 0) return [];

    const found = [];
    const visit = (node, ancestors) => {
        if (node == null || typeof node.type !== 'string') return;
        if (
            node.type === 'CallExpression' &&
            node.callee.type === 'Identifier' &&
            locals.has(node.callee.name)
        ) {
            const name = getFunctionName(ancestors);
            found.push({ kind: getKind(name), name });
        }
        const next = [...ancestors, node];
        for (const value of Object.values(node)) {
            if (Array.isArray(value)) {
                for (const child of value) visit(child, next);
            } else if (value != null && typeof value === 'object') {
                visit(value, next);
            }
        }
    };
    visit(program, []);
    return found;
}

// the name of the function nearest the call: its own, or the variable,
// property or export it is assigned to
function getFunctionName(ancestors) {
    for (let index = ancestors.length - 1; index >= 0; index--) {
        const node = ancestors[index];
        if (!/Function/.test(node.type)) continue;
        if (node.id?.name != null) return node.id.name;
        for (let outer = index - 1; outer >= 0; outer--) {
            const parent = ancestors[outer];
            if (parent.type === 'VariableDeclarator') return parent.id.name ?? null;
            if (parent.type === 'Property') return parent.key.name ?? null;
            if (parent.type === 'ExportDefaultDeclaration') return 'default';
            // a wrapper such as memo() or forwardRef(): keep looking outward
            if (parent.type !== 'CallExpression') break;
        }
        return null;
    }
    return null;
}

function getKind(name) {
    if (name == null) return 'other';
    if (/^use[A-Z0-9]/.test(name)) return 'hook';
    if (/^[A-Z]/.test(name) || name === 'default') return 'component';
    return 'other';
}

/** the longest stretch of a sheet’s text that a JS string would hold unescaped */
export function getProbe(css) {
    const runs = css.split(/["'\\\n]/);
    return runs.reduce(
        (longest, run) => (run.length > longest.length ? run : longest),
        '',
    );
}

function getSizes(text) {
    return { bytes: Buffer.byteLength(text), gzipBytes: gzipSync(text).length };
}

/**
 * The plugin that gathers the numbers and the svg-react demo’s code
 * @param {{ root: string }} options
 * @returns {import('vite').Plugin}
 */
export default function siteBuild({ root }) {
    const siteStatsId = `\0${SITE_STATS}`;
    const svgReactExamplesId = `\0${SVG_REACT_EXAMPLES}`;
    const svgReactComponentId = `\0${SVG_REACT_COMPONENT}`;
    // the examples’ module, shared by the client and SSR builds, so OXVG runs
    // over them once, and dropped when a file it was made from changes (in dev)
    let svgReactExamples;
    let svgReactExampleFiles = new Set();
    // the plugin set up with each variant’s options, and for the command
    // running: it compiles to the dev JSX runtime under the dev server, as
    // for a ?react import
    const variantPlugins = new Map();
    const getVariantPlugin = ({ dimensions, icon, optimize }, command) => {
        const key = `${command}:${optimize}:${icon}:${dimensions}`;
        if (!variantPlugins.has(key)) {
            const plugin = svgReact({ optimize, svg: { dimensions, icon } });
            variantPlugins.set(
                key,
                plugin.configResolved({ command, root }).then(() => plugin),
            );
        }
        return variantPlugins.get(key);
    };
    const clientDirectory = join(root, 'dist/client');

    // the site’s own source, and the kit’s packages (which arrive compiled,
    // from their builds); a third-party module counts as neither
    const siteDirectory = join(root, 'src') + sep;
    const packagesDirectory = join(root, '..') + sep;
    // each module’s memoized functions, by id, as the transform found them:
    // generateBundle keeps the ones tree-shaking left in
    const memoizedById = new Map();

    const isClientBuild = (environment) =>
        environment.config.consumer === 'client' && environment.mode === 'build';

    return {
        generateBundle: {
            // after Vite’s own, which takes its hash-update marker out of
            // each .css asset: this reads the sheets as they ship
            order: 'post',
            handler(_options, bundle) {
                if (!isClientBuild(this.environment)) return;
                const chunks = Object.values(bundle).filter(
                    (file) => file.type === 'chunk',
                );
                const initial = getInitialChunks(chunks);
                for (const chunk of initial) {
                    if (chunk.name === CODE_EDITOR_CHUNK || chunk.name === LEZER_CHUNK) {
                        this.error(
                            `${chunk.fileName} loads with the entry, so every page loads it: keep the ${chunk.name} group to modules that only on-demand chunks import`,
                        );
                    }
                }
                // every JavaScript file the client can load: its chunks, and
                // those emitted as assets, such as the compiler’s worker
                const scripts = Object.values(bundle).flatMap((file) => {
                    if (file.type === 'chunk') return [file.code];
                    if (!file.fileName.endsWith('.js')) return [];
                    return [Buffer.from(file.source).toString()];
                });
                const javaScript = scripts.join('\n');
                const sheets = [];
                for (const file of Object.values(bundle)) {
                    if (file.type !== 'asset' || !file.fileName.endsWith('.css'))
                        continue;
                    const css = String(file.source);
                    const original = file.originalFileNames[0];
                    const href =
                        original == null
                            ? null
                            : toPosix(relative(root, resolve(root, original)));
                    sheets.push({
                        // the path from the site root, as the sheet’s href has it
                        href,
                        inJavaScript: javaScript.includes(getProbe(css)),
                        url: `/${file.fileName}`,
                        ...getSizes(css),
                    });
                }
                sheets.sort((first, second) => (first.url < second.url ? -1 : 1));
                // what ships: the memoized functions whose declarations are still
                // in a chunk’s rendered code (a bundler may suffix a name with $1),
                // and the SVGs imported with ?react
                const memoized = [];
                const svgFiles = new Set();
                for (const chunk of chunks) {
                    for (const [id, module] of Object.entries(chunk.modules)) {
                        if (id.startsWith(SVG_REACT_PREFIX)) {
                            svgFiles.add(
                                toPosix(
                                    relative(root, id.slice(SVG_REACT_PREFIX.length)),
                                ),
                            );
                        }
                        for (const item of memoizedById.get(id) ?? []) {
                            if (isDeclaredIn(module.code ?? '', item.name))
                                memoized.push(item);
                        }
                    }
                }
                const count = (source, kind) =>
                    memoized.filter(
                        (item) => item.source === source && item.kind === kind,
                    ).length;
                const stats = {
                    compiler: {
                        kit: {
                            components: count('kit', 'component'),
                            hooks: count('kit', 'hook'),
                        },
                        site: {
                            components: count('site', 'component'),
                            hooks: count('site', 'hook'),
                        },
                    },
                    css: { sheets },
                    javaScript: {
                        bytes: scripts.reduce(
                            (total, text) => total + Buffer.byteLength(text),
                            0,
                        ),
                        entryBytes: [...initial].reduce(
                            (total, chunk) => total + Buffer.byteLength(chunk.code),
                            0,
                        ),
                    },
                    svg: [...svgFiles].sort((first, second) => (first < second ? -1 : 1)),
                };
                this.emitFile({
                    fileName: STATS_FILE,
                    source: `${JSON.stringify(stats, null, 2)}\n`,
                    type: 'asset',
                });
            },
        },
        async load(id) {
            if (id === svgReactExamplesId) {
                svgReactExamples ??= getSVGReactExamples(root);
                const { code, files } = await svgReactExamples;
                svgReactExampleFiles = files;
                for (const file of files) this.addWatchFile(file);
                return code;
            }
            if (id.startsWith(svgReactComponentId)) {
                const query = new URLSearchParams(id.slice(id.indexOf('?')));
                const file = join(root, query.get('file'));
                this.addWatchFile(file);
                const plugin = await getVariantPlugin(
                    {
                        dimensions: query.get('dimensions') === 'true',
                        icon: query.get('icon') === 'true',
                        optimize: query.get('optimize') === 'true',
                    },
                    this.environment.config.command,
                );
                const { code } = await plugin.load.handler.call(
                    { addWatchFile: () => undefined },
                    `${SVG_REACT_PREFIX}${file}`,
                );
                return code;
            }
            if (id === siteStatsId) {
                // only the server build has numbers, from the client build
                // before it; in dev and on the client, there are none
                if (
                    this.environment.mode !== 'build' ||
                    isClientBuild(this.environment)
                ) {
                    return 'export default null;';
                }
                const text = await readFile(join(clientDirectory, STATS_FILE), 'utf8');
                return `export default ${text};`;
            }
            return null;
        },
        name: 'uikit-site:build',
        resolveId(source) {
            if (source === SITE_STATS) return siteStatsId;
            if (source === SVG_REACT_EXAMPLES) return svgReactExamplesId;
            if (source.startsWith(`${SVG_REACT_COMPONENT}?`)) return `\0${source}`;
            return null;
        },
        transform: {
            order: 'post',
            handler(code, id) {
                if (!isClientBuild(this.environment)) return null;
                if (!code.includes(COMPILER_RUNTIME)) return null;
                const [file] = id.split('?');
                const source = file.startsWith(siteDirectory)
                    ? 'site'
                    : file.startsWith(packagesDirectory) && !file.includes('node_modules')
                      ? 'kit'
                      : null;
                if (source == null) return null;
                memoizedById.set(
                    id,
                    findMemoized(code).map((item) => ({ ...item, source })),
                );
                return null;
            },
        },
        watchChange(id) {
            if (svgReactExampleFiles.has(id)) svgReactExamples = undefined;
        },
    };
}

/** whether rendered code still declares a function by that name */
export function isDeclaredIn(code, name) {
    // an anonymous function has no declaration to look for: its module being
    // in the chunk is all there is to go on
    if (name == null || name === 'default') return true;
    const escaped = name.replace(/\$/g, '\\$');
    return new RegExp(
        `(?:\\bfunction\\s+|\\b(?:const|let|var)\\s+)${escaped}(?:\\$\\d+)?(?![\\w$])`,
    ).test(code);
}
