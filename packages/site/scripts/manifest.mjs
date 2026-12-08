// the client build’s manifest, walked: which chunk files a module loads, and
// which a page that renders a lazy module preloads for it

/** @typedef {import('vite').Manifest} Manifest */

/**
 * the chunk files a manifest entry loads, itself first, then its static imports
 * @param {Manifest} manifest
 * @param {string} key
 * @returns {Array<string>}
 */
export function getChunkFiles(manifest, key) {
    const files = [];
    const queue = [key];
    const seen = new Set();
    while (queue.length > 0) {
        const current = queue.shift();
        if (seen.has(current)) continue;
        seen.add(current);
        const chunk = manifest[current];
        if (chunk == null) throw new Error(`The build manifest has no ${current}`);
        files.push(chunk.file);
        queue.push(...(chunk.imports ?? []));
    }
    return files;
}

/**
 * the URLs of the chunks each dynamically imported module needs beyond the
 * entry’s, by its path from the site root: what a page that renders it
 * preloads
 * @param {Manifest} manifest
 * @param {string} entryKey
 * @returns {Record<string, Array<string>>}
 */
export function getModulePreloads(manifest, entryKey) {
    const entryFiles = new Set(getChunkFiles(manifest, entryKey));
    const preloads = {};
    for (const [key, chunk] of Object.entries(manifest)) {
        if (chunk.isDynamicEntry !== true) continue;
        preloads[key] = getChunkFiles(manifest, key)
            .filter((file) => !entryFiles.has(file))
            .map((file) => `/${file}`);
    }
    return preloads;
}
