// one sample: start a Vite dev server (no listening) and transform every
// `.svg?react` module in the corpus once, as a cold first page load would
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';

const urls = [...readFileSync('entry.tsx', 'utf8').matchAll(/from "\.(\/[^"]+)"/g)].map(
    (match) => match[1],
);

const start = performance.now();
const server = await createServer({
    configFile: './vite.config.mjs',
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, ws: false },
});
const ready = performance.now();
let bytes = 0;
for (const url of urls) {
    const result = await server.environments.client.transformRequest(url);
    if (result == null || !result.code.includes('svg'))
        throw new Error(`no code: ${url}`);
    bytes += result.code.length;
}
const done = performance.now();
await server.close();
console.log(
    JSON.stringify({
        bytes,
        count: urls.length,
        startup: ready - start,
        total: done - start,
        transforms: done - ready,
    }),
);
