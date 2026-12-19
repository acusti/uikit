import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
    copyFileSync,
    existsSync,
    mkdirSync,
    readFileSync,
    readdirSync,
    writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const usage =
    'Usage: node prepare.mjs /path/to/project /path/to/new-run-directory [--scan <directory>] [--alias <prefix>=<directory>]';
const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
        // import prefixes the project’s bundler resolves, as `~/=src`: the
        // directory is relative to the project
        alias: { default: [], multiple: true, type: 'string' },
        // the directory to search for imports, relative to the project
        scan: { default: '.', type: 'string' },
    },
});
if (positionals.length !== 2) throw new Error(usage);
const [source, destination] = positionals.map((value) => path.resolve(value));
if (existsSync(destination))
    throw new Error(`Destination already exists: ${destination}`);
const aliases = values.alias.map((alias) => {
    const separator = alias.indexOf('=');
    if (separator < 1) throw new Error(usage);
    return {
        directory: path.join(source, alias.slice(separator + 1)),
        prefix: alias.slice(0, separator),
    };
});
const skippedDirectories = new Set(['build', 'coverage', 'dist', 'node_modules']);

function sourceFiles(directory) {
    const found = [];
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
        const file = path.join(directory, entry.name);
        if (entry.isDirectory()) {
            if (
                entry.name.startsWith('.') ||
                skippedDirectories.has(entry.name) ||
                /^(?:tests?|__tests__)$/.test(entry.name) ||
                file === destination
            )
                continue;
            found.push(...sourceFiles(file));
        } else if (
            /\.[cm]?[jt]sx?$/.test(entry.name) &&
            !/\.(?:test|spec)\./.test(entry.name)
        ) {
            found.push(file);
        }
    }
    return found;
}

// the source with its comments replaced by spaces, so that an import inside
// one isn’t found. Strings and template literals are stepped over, since a
// `//` or `/*` inside one doesn’t start a comment.
function withoutComments(code) {
    let result = '';
    let index = 0;
    while (index < code.length) {
        const character = code[index];
        const pair = code.slice(index, index + 2);
        let end = index + 1;
        if (pair === '//') {
            end = code.indexOf('\n', index);
            if (end === -1) end = code.length;
        } else if (pair === '/*') {
            end = code.indexOf('*/', index + 2);
            end = end === -1 ? code.length : end + 2;
        } else if (character === "'" || character === '"' || character === '`') {
            // a quote that isn’t closed (in a regex literal, say) ends at the
            // line break, as a string would have to
            while (end < code.length && code[end] !== character) {
                if (code[end] === '\n' && character !== '`') break;
                end += code[end] === '\\' ? 2 : 1;
            }
            end = Math.min(end + 1, code.length);
        }
        const text = code.slice(index, end);
        result += pair === '//' || pair === '/*' ? text.replace(/[^\n]/g, ' ') : text;
        index = end;
    }
    return result;
}

// 1. a static import or re-export, which starts its line and has only an
//    import clause between the keyword and the specifier
// 2. a dynamic import()
const importPatterns = [
    /^[ \t]*(?:import|export)\b[\w\s{},*$]*['"]([^'"\r\n]+\.svg\?react)['"]/gm,
    /\bimport\(\s*['"]([^'"\r\n]+\.svg\?react)['"]/g,
];

const files = new Set();
const importSites = [];
const skipped = [];
for (const importer of sourceFiles(path.join(source, values.scan)).sort()) {
    const code = withoutComments(readFileSync(importer, 'utf8'));
    const specifiers = importPatterns
        .flatMap((pattern) => [...code.matchAll(pattern)])
        .sort((a, b) => a.index - b.index)
        .map((match) => match[1]);
    for (const specifier of specifiers) {
        const request = specifier.slice(0, -'?react'.length);
        const alias = aliases.find(({ prefix }) => specifier.startsWith(prefix));
        const svg =
            alias == null
                ? specifier.startsWith('.')
                    ? path.resolve(path.dirname(importer), request)
                    : null
                : path.join(alias.directory, request.slice(alias.prefix.length));
        // a bare specifier, or a file that isn’t there
        if (svg == null || !existsSync(svg)) {
            skipped.push(`${path.relative(source, importer)}: ${specifier}`);
            continue;
        }
        const relative = path.relative(source, svg);
        if (
            path.isAbsolute(relative) ||
            relative === '..' ||
            relative.startsWith(`..${path.sep}`)
        )
            throw new Error(`SVG outside the project: ${svg}`);
        files.add(relative);
        importSites.push({
            importer: path.relative(source, importer),
            specifier,
            file: relative,
        });
    }
}
if (skipped.length > 0) {
    console.warn(
        `Skipped ${skipped.length} unresolved specifiers (pass --alias for a prefix your bundler resolves):\n  ${skipped.join('\n  ')}`,
    );
}
if (files.size === 0) throw new Error('No SVG imports found');

mkdirSync(destination, { recursive: true });
const harness = path.dirname(fileURLToPath(import.meta.url));
for (const file of [
    'package.json',
    'bun.lock',
    'vite.config.mjs',
    'bench.mjs',
    'dev-bench.mjs',
    'dev-sample.mjs',
]) {
    copyFileSync(path.join(harness, file), path.join(destination, file));
}
const manifest = [...files].sort().map((file) => {
    const bytes = readFileSync(path.join(source, file));
    const target = path.join(destination, file);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, bytes);
    return {
        path: file,
        bytes: bytes.length,
        sha256: createHash('sha256').update(bytes).digest('hex'),
    };
});
let sourceCommit = null;
try {
    sourceCommit = execFileSync('git', ['-C', source, 'rev-parse', 'HEAD'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
} catch {
    // the project isn’t a git checkout
}
const corpus = {
    sourceCommit,
    selection: `SVG ?react imports (static, re-exported and dynamic) in non-test JS/TS under ${values.scan}; relative paths and --alias prefixes resolved, files deduplicated and copied before timing`,
    importSites,
    files: manifest,
    sha256: createHash('sha256').update(JSON.stringify(manifest)).digest('hex'),
    totalBytes: manifest.reduce((sum, file) => sum + file.bytes, 0),
};
writeFileSync(
    path.join(destination, 'corpus.json'),
    JSON.stringify(corpus, null, 2) + '\n',
);
writeFileSync(
    path.join(destination, 'entry.tsx'),
    manifest
        .map(
            (file, index) =>
                `export { default as Icon${index} } from ${JSON.stringify('./' + file.path + '?react')};`,
        )
        .join('\n') + '\n',
);
console.log(
    `Prepared ${manifest.length} SVGs from ${importSites.length} import sites (${corpus.totalBytes} bytes) in ${destination}`,
);
