// The site’s own numbers, from site-stats.json, which the client build
// writes beside itself (see scripts/site-build.mjs). The server build
// imports them; the client fetches the same file, so a demo that shows them
// suspends once while it hydrates, keeping the prerendered HTML meanwhile.
import { use } from 'react';
import serverStats from 'virtual:site-stats';

export type SheetStats = {
    bytes: number;
    gzipBytes: number;
    /** its path from the site root, e.g. src/tokens.css */
    href: null | string;
    /** whether any of its text turned up in the client’s JavaScript */
    inJavaScript: boolean;
    /** the stripped sheet’s .css file, which a client fetches when it needs it */
    url: string;
};

export type SiteStats = {
    compiler: { kit: MemoizedCounts; site: MemoizedCounts };
    css: {
        sheets: ReadonlyArray<SheetStats>;
    };
    /**
     * the client’s JavaScript: every file together, and the entry and the
     * chunks it imports, which every page loads (the rest loads with the pages
     * that show it, such as a demo, or on demand, such as the live editor and
     * the compiler’s worker)
     */
    javaScript: {
        bytes: number;
        entryBytes: number;
    };
    /** each SVG imported with ?react, by its path from the site root */
    svg: ReadonlyArray<string>;
};

type MemoizedCounts = { components: number; hooks: number };

export const STATS_URL = '/site-stats.json';

let request: null | Promise<null | SiteStats> = null;

/**
 * The build’s numbers: from the server build when prerendering, fetched on
 * the client (suspending until they arrive), and null in dev, where nothing
 * has been built. Render it below a Suspense boundary.
 */
export function useSiteStats(): null | SiteStats {
    if (import.meta.env.SSR) return serverStats as null | SiteStats;
    return use(fetchSiteStats());
}

function fetchSiteStats(): Promise<null | SiteStats> {
    request ??= fetch(STATS_URL)
        .then((response) =>
            response.ok ? (response.json() as Promise<SiteStats>) : null,
        )
        .catch(() => null);
    return request;
}

/** a byte count in kilobytes, or megabytes from 1000 KB, to one decimal place */
export function formatKB(bytes: number) {
    return bytes >= 1_000_000
        ? `${(bytes / 1_000_000).toFixed(1)} MB`
        : `${(bytes / 1000).toFixed(1)} KB`;
}
