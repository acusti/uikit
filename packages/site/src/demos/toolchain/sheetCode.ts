// The styling demo’s code views as text. The build prints the same text
// when it writes site-stats.json, with each view highlighted
// (scripts/site-build.mjs), so the demo can look its segments up by text.

/** the sheet’s own precedence, so the HTML gives it a <style> of its own */
export const PRECEDENCE = 'sheet-demo';

/** the <style> React renders for a sheet, as the prerendered HTML has it */
export function getStyleTag(href: string, css: string) {
    return `<style data-precedence="${PRECEDENCE}" data-href="${href}">${css}</style>`;
}

/** what the client’s JavaScript imports for a stripped sheet */
export function getClientImport(href: string, url: string) {
    return `{ href: ${JSON.stringify(href)}, url: ${JSON.stringify(url)} }`;
}
