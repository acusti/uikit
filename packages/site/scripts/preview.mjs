// Serves the build in dist/client the way Netlify does: a directory’s
// index.html for its path, and 404.html for anything missing.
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
    '.png': 'image/png',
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

createServer(async (request, response) => {
    const { pathname } = new URL(request.url ?? '/', 'http://localhost');
    const file = await findFile(pathname);
    response.statusCode = file == null ? 404 : 200;
    const served = file ?? join(directory, '404.html');
    response.setHeader(
        'content-type',
        TYPES[extname(served)] ?? 'application/octet-stream',
    );
    response.end(await readFile(served));
}).listen(port, () => console.log(`uikit site build on http://localhost:${port}`));
