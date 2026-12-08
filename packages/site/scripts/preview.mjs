// Serves the build in dist/client the way Netlify does: a directory’s
// index.html for its path, 404.html for anything missing, and the headers
// the build’s _headers file sets.
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const directory = join(dirname(fileURLToPath(import.meta.url)), '../dist/client');
const port = Number(process.env.PORT ?? 4173);
const TYPES = {
    '.css': 'text/css',
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript',
    '.json': 'application/json',
    '.svg': 'image/svg+xml',
    '.wasm': 'application/wasm',
    '.woff2': 'font/woff2',
};

async function findFile(pathname) {
    let decoded;
    try {
        decoded = decodeURIComponent(pathname);
    } catch {
        // malformed percent-encoding: no such file
        return null;
    }
    const file = join(directory, normalize(decoded));
    if (!file.startsWith(directory)) return null;
    try {
        const stats = await stat(file);
        return stats.isDirectory() ? findFile(join(pathname, 'index.html')) : file;
    } catch {
        return null;
    }
}

/**
 * The rules in the build’s _headers file, each a path (exact, or a prefix
 * ending in *) and the headers Netlify sends with it
 * @returns {Promise<Array<{ headers: Array<[string, string]>, path: string }>>}
 */
async function readHeaders() {
    const rules = [];
    let text = '';
    try {
        text = await readFile(join(directory, '_headers'), 'utf8');
    } catch {
        return rules;
    }
    for (const line of text.split('\n')) {
        if (line.trim() === '' || line.trimStart().startsWith('#')) continue;
        if (line.startsWith(' ')) {
            const index = line.indexOf(':');
            rules
                .at(-1)
                ?.headers.push([
                    line.slice(0, index).trim(),
                    line.slice(index + 1).trim(),
                ]);
        } else {
            rules.push({ headers: [], path: line.trim() });
        }
    }
    return rules;
}

const headerRules = await readHeaders();

/**
 * @param {string} rulePath
 * @param {string} pathname
 */
function matchesRule(rulePath, pathname) {
    return rulePath.endsWith('*')
        ? pathname.startsWith(rulePath.slice(0, -1))
        : rulePath === pathname;
}

createServer(async (request, response) => {
    const { pathname } = new URL(request.url ?? '/', 'http://localhost');
    const file = await findFile(pathname);
    response.statusCode = file == null ? 404 : 200;
    const served = file ?? join(directory, '404.html');
    for (const rule of headerRules) {
        if (!matchesRule(rule.path, pathname)) continue;
        for (const [name, value] of rule.headers) response.setHeader(name, value);
    }
    response.setHeader(
        'content-type',
        TYPES[extname(served)] ?? 'application/octet-stream',
    );
    response.end(await readFile(served));
}).listen(port, () => console.log(`uikit site build on http://localhost:${port}`));
