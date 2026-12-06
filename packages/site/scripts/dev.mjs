// Serves the site from Vite’s dev server, rendering each page on the server
// as the build prerenders it, then hydrating it. Workspace packages come
// from their builds, so run `bun run build` at the repo root first.
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createServer as createViteServer } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT ?? 5173);
const server = createServer();
const vite = await createViteServer({
    appType: 'custom',
    root,
    server: { hmr: { server }, middlewareMode: true },
});

server.on('request', (request, response) => {
    vite.middlewares(request, response, async (middlewareError) => {
        if (middlewareError != null) {
            response.statusCode = 500;
            response.end(String(middlewareError?.stack ?? middlewareError));
            return;
        }
        try {
            const { pathname } = new URL(request.url ?? '/', 'http://localhost');
            const { matchRoute, render } = await vite.ssrLoadModule(
                '/src/entry-server.tsx',
            );
            const html = await render(pathname, {
                bootstrapModules: ['/@vite/client', '/src/entry-client.tsx'],
            });
            response.statusCode = matchRoute(pathname).kind === 'not-found' ? 404 : 200;
            response.setHeader('content-type', 'text/html; charset=utf-8');
            response.end(html);
        } catch (error) {
            vite.ssrFixStacktrace(error);
            response.statusCode = 500;
            response.end(String(error?.stack ?? error));
        }
    });
});

server.listen(port, 'localhost', () =>
    console.log(`uikit site on http://localhost:${port}`),
);
