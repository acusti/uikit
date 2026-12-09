import { prerender } from 'react-dom/static';

import App from './App.js';

export { getOGImages } from './og.js';
export { getRoutePaths, matchRoute, NOT_FOUND_PATH } from './router.js';

type Options = {
    bootstrapModules: Array<string>;
    modulePreloads?: Record<string, Array<string>>;
    preloads?: Array<string>;
};

/** renders the page at a path to a complete HTML document */
export async function render(
    pathname: string,
    { bootstrapModules, modulePreloads, preloads }: Options,
) {
    const { prelude } = await prerender(
        <App modulePreloads={modulePreloads} pathname={pathname} preloads={preloads} />,
        { bootstrapModules },
    );
    return new Response(prelude).text();
}
