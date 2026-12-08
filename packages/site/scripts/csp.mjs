// The site’s Content Security Policy, which the build writes to a Netlify
// _headers file beside the pages it prerenders. Each directive, and why it
// allows what it does:
//
// 1. default-src 'self': everything the site loads is its own: scripts,
//    styles, the font, site-stats.json, the compiler’s WASM.
// 2. script-src adds:
//    - 'unsafe-eval': the live editor runs the visitor’s code with
//      new Function (src/live/evaluate.ts)
//    - 'wasm-unsafe-eval': the Compiled tab compiles React Compiler’s WASM,
//      in a worker that browsers may give the page’s policy
//    - a hash for each inline script in a page: React’s prerender inlines a
//      few to reveal Suspense boundaries, and they change with React
// 3. style-src adds 'unsafe-inline': @acusti/styling puts each page’s sheets
//    in <style> elements, and components set style attributes (custom
//    properties such as --chars, field-sizing), which hashes can’t cover.
// 4. img-src adds data:: the kit’s CSS draws icons, such as the dropdown’s
//    chevron, as data: SVG masks.
// 5. object-src 'none', base-uri 'self', form-action 'self' and
//    frame-ancestors 'none' close what default-src doesn’t: plugins, a
//    <base> that would move every relative URL, form posts elsewhere, and
//    framing by another site.
//
// The policy covers the site’s own routes, not /storybook/, whose build runs
// inline scripts of its own and frames its preview: the rules name each
// route rather than /*, which would match Storybook too.
import { createHash } from 'node:crypto';

/** the inline scripts in a page’s HTML: <script> elements without a src */
export function getInlineScripts(html) {
    const scripts = [];
    for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
        const [, attributes, text] = match;
        if (/\bsrc\s*=/.test(attributes) || text === '') continue;
        scripts.push(text);
    }
    return scripts;
}

/** a CSP source expression for an inline script’s exact text */
export function getScriptHash(text) {
    return `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`;
}

/**
 * The policy for a set of prerendered pages, with a hash for every inline
 * script any of them holds
 * @param {Array<string>} pages the pages’ HTML
 */
export function getContentSecurityPolicy(pages) {
    const hashes = new Set();
    for (const html of pages) {
        for (const script of getInlineScripts(html)) hashes.add(getScriptHash(script));
    }
    return [
        "default-src 'self'",
        `script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval'${[...hashes]
            .sort((first, second) => (first < second ? -1 : 1))
            .map((hash) => ` ${hash}`)
            .join('')}`,
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data:",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    ].join('; ');
}

/**
 * A Netlify _headers file that sends the policy with each route
 * @param {Array<string>} paths each route’s path, plus the 404 page’s file
 * @param {string} policy
 */
export function getHeadersFile(paths, policy) {
    return paths
        .map((path) => `${path}\n  Content-Security-Policy: ${policy}\n`)
        .join('\n');
}
