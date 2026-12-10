import { Style } from '@acusti/styling';
import { useEffect } from 'react';
import { preload, preloadModule } from 'react-dom';

import fontURL from './fonts/jost-latin-wght-normal.woff2?url';
import { markHydrated, ModulePreloads } from './lazyModule.js';
import { getOGImage, OG_IMAGE_SIZE, SITE_DESCRIPTION, SITE_URL } from './og.js';
import Home from './pages/Home.js';
import NotFound from './pages/NotFound.js';
import PackagePage from './pages/PackagePage.js';
import Stage from './pages/Stage.js';
import Rail from './Rail.js';
import { MAIN_ID, matchRoute, type Route, useRoutedPathname } from './router.js';
import codeSheet from './code.css?sheet';
import shellSheet from './shell.css?sheet';
import tokensSheet from './tokens.css?sheet';

type Props = {
    /** the chunks of each lazy module, by path, from the server render */
    modulePreloads?: Readonly<Record<string, ReadonlyArray<string>>> | null;
    pathname: string;
    /** module URLs to preload, from the server render */
    preloads?: ReadonlyArray<string>;
};

const SITE_NAME = 'uikit';
const COUNTERSCALE_SITE_ID = 'uikit.acusti.ca';
const COUNTERSCALE_SCRIPT_URL = 'https://counterscale.andrew-ab6.workers.dev/tracker.js';

export default function App({
    modulePreloads = null,
    pathname: initialPathname,
    preloads = [],
}: Props) {
    const pathname = useRoutedPathname(initialPathname);
    useEffect(markHydrated, []);
    const route = matchRoute(pathname);
    const image = getOGImage(route);

    preload(fontURL, { as: 'font', crossOrigin: 'anonymous', type: 'font/woff2' });
    for (const href of preloads) preloadModule(href);

    return (
        <html lang="en">
            <head>
                <meta charSet="utf-8" />
                <meta content="width=device-width, initial-scale=1" name="viewport" />
                <meta content="#141414" name="theme-color" />
                <link href="/favicon.svg" rel="icon" type="image/svg+xml" />
                <title>{getTitle(route)}</title>
                <meta content={getDescription(route)} name="description" />
                {/* what a link to the page shows where it’s shared */}
                <meta content={getTitle(route)} property="og:title" />
                <meta content={getDescription(route)} property="og:description" />
                <meta content="website" property="og:type" />
                <meta content={SITE_NAME} property="og:site_name" />
                {route.kind === 'not-found' ? null : (
                    <meta content={`${SITE_URL}${pathname}`} property="og:url" />
                )}
                <meta content={`${SITE_URL}${image.path}`} property="og:image" />
                <meta content={String(OG_IMAGE_SIZE.width)} property="og:image:width" />
                <meta content={String(OG_IMAGE_SIZE.height)} property="og:image:height" />
                <meta content={image.alt} property="og:image:alt" />
                <meta content="summary_large_image" name="twitter:card" />
                <meta content={image.alt} name="twitter:image:alt" />
            </head>
            <body>
                <Style precedence="low" sheet={tokensSheet} />
                <Style precedence="low" sheet={shellSheet} />
                <Style precedence="low" sheet={codeSheet} />
                <a className="skip-link" href={`#${MAIN_ID}`}>
                    Skip to content
                </a>
                <Rail route={route} />
                <ModulePreloads value={modulePreloads}>
                    <main className="main" id={MAIN_ID} tabIndex={-1}>
                        {route.kind === 'home' ? <Home /> : null}
                        {route.kind === 'package' ? (
                            <PackagePage item={route.package} key={route.package.slug} />
                        ) : null}
                        {route.kind === 'stage' ? <Stage /> : null}
                        {route.kind === 'not-found' ? <NotFound /> : null}
                    </main>
                </ModulePreloads>
                {isCounterscaleEnabled() ? (
                    <script
                        data-site-id={COUNTERSCALE_SITE_ID}
                        defer
                        id="counterscale-script"
                        src={COUNTERSCALE_SCRIPT_URL}
                    />
                ) : null}
            </body>
        </html>
    );
}

export function isCounterscaleEnabled(
    isProd: boolean = import.meta.env.PROD,
    siteURL: string = SITE_URL,
) {
    return isProd && siteURL === 'https://uikit.acusti.ca';
}

function getDescription(route: Route) {
    if (route.kind === 'package') return route.package.pitch;
    return SITE_DESCRIPTION;
}

function getTitle(route: Route) {
    switch (route.kind) {
        case 'home':
            return `${SITE_NAME}: React components, hooks and build tools`;
        case 'not-found':
            return `Not found · ${SITE_NAME}`;
        case 'package':
            return `${route.package.name} · ${SITE_NAME}`;
        case 'stage':
            return `Stage · ${SITE_NAME}`;
    }
}
