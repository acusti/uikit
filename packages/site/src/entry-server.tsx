import { prerender } from 'react-dom/static';

import App from './App.js';

export { getRoutePaths, matchRoute, NOT_FOUND_PATH } from './router.js';

type Options = {
    bootstrapModules: Array<string>;
    preloads?: Array<string>;
};

/** renders the page at a path to a complete HTML document */
export async function render(pathname: string, { bootstrapModules, preloads }: Options) {
    const { prelude } = await prerender(<App pathname={pathname} preloads={preloads} />, {
        bootstrapModules,
    });
    return new Response(prelude).text();
}
