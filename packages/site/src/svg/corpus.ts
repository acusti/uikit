// What the parity tests run through napi and through the browser’s OXVG:
// the plugin’s fixtures, the repo’s real SVGs, and input OXVG rejects or a
// visitor could paste. Read from disk, so they run in Node only.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../../../..');

const readSVGs = (directory: string, recursive = false) =>
    readdirSync(join(repoRoot, directory), { recursive, withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith('.svg'))
        .map((entry) => join(entry.parentPath, entry.name));

/** a corpus entry: a file name, as the plugin would be given it, and its text */
export type CorpusEntry = { name: string; svg: string };

const files: Array<CorpusEntry> = [
    ...readSVGs('packages/vite-plugin-svg-react/src/fixtures'),
    ...readSVGs('packages/site/src', true),
    ...readSVGs('packages/docs/stories/assets'),
    join(repoRoot, 'wordmark.svg'),
].map((file) => ({
    name: relative(repoRoot, file),
    svg: readFileSync(file, 'utf8'),
}));

// each is here for a way the two bindings, or the plugin around them, could
// part: a different error, or output where the other fails
const pasted: Array<CorpusEntry> = Object.entries({
    // what a visitor might paste by mistake
    'empty.svg': '',
    'whitespace.svg': '  \n ',
    'text.svg': 'not an SVG',
    'html.svg': '<html><body><svg></svg></body></html>',
    // malformed markup, each failing in a different place
    'unclosed-root.svg': '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1"/>',
    'unclosed-tag.svg': '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1"',
    'mismatched.svg': '<svg xmlns="http://www.w3.org/2000/svg"><g></path></svg>',
    'unquoted.svg': '<svg xmlns="http://www.w3.org/2000/svg" width=24></svg>',
    'duplicate-attribute.svg': '<svg xmlns="http://www.w3.org/2000/svg" a="1" a="2"/>',
    'unknown-entity.svg':
        '<svg xmlns="http://www.w3.org/2000/svg"><text>&nope;</text></svg>',
    'unbound-prefix.svg': '<svg xmlns="http://www.w3.org/2000/svg"><x:g/></svg>',
    'two-roots.svg': '<svg xmlns="http://www.w3.org/2000/svg"/><svg/>',
    // what an inline <svg> copied from a page looks like: no xmlns
    'no-xmlns.svg': '<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>',
    // classic Illustrator declares its namespaces as entities in a DTD,
    // which the plugin blanks before OXVG sees it
    'illustrator.svg': [
        '<?xml version="1.0" encoding="utf-8"?>',
        '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd" [',
        '\t<!ENTITY ns_svg "http://www.w3.org/2000/svg">',
        ']>',
        '<svg xmlns="&ns_svg;" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>',
    ].join('\n'),
    // ids that cleanupIds minifies and prefixIds prefixes, referenced from
    // attributes, url() and a <style>
    'ids.svg': [
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 10 10">',
        '<style>#shape{stroke:url(#gradient)}</style>',
        '<defs><linearGradient id="gradient"><stop offset="0" stop-color="red"/></linearGradient></defs>',
        '<rect id="shape" fill="url(#gradient)" width="10" height="10"/>',
        '<use xlink:href="#shape" href="#shape"/>',
        '</svg>',
    ].join(''),
    // an editor’s namespace, which removeEditorsNSData can be told to remove
    'editor-namespace.svg':
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:e="http://example.com/ns" e:a="1"><e:g/><path d="M0 0h1"/></svg>',
    // comments that removeComments can be told to keep
    'comments.svg':
        '<svg xmlns="http://www.w3.org/2000/svg"><!-- keep this --><!-- not this --><path d="M0 0h1"/></svg>',
    'crlf.svg':
        '<svg xmlns="http://www.w3.org/2000/svg">\r\n<g>\r\n<path d="M0 0"/>\r\n</g>\r\n</svg>',
    'bom.svg': '\uFEFF<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1"/></svg>',
    'non-ascii.svg':
        '<svg xmlns="http://www.w3.org/2000/svg"><title>flèche 箭头 😀</title></svg>',
}).map(([name, svg]) => ({ name, svg }));

export const CORPUS: ReadonlyArray<CorpusEntry> = [...files, ...pasted];
