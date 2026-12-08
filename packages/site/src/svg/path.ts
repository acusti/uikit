// node:path for vite-plugin-svg-react’s source in the browser: the
// functions the plugin calls, with POSIX semantics, as Node gives on Linux
// and macOS. There’s no working directory, so a relative path resolves
// against the root, as it would in Node run from `/`.

export const sep = '/';

export function basename(path: string): string {
    const trimmed = path.replace(/\/+$/, '');
    return trimmed.slice(trimmed.lastIndexOf('/') + 1);
}

export function join(...paths: Array<string>): string {
    const joined = paths.filter((path) => path !== '').join('/');
    return joined === '' ? '.' : normalize(joined);
}

export function relative(from: string, to: string): string {
    const fromSegments = resolve(from).split('/').filter(Boolean);
    const toSegments = resolve(to).split('/').filter(Boolean);
    let common = 0;
    while (
        common < fromSegments.length &&
        common < toSegments.length &&
        fromSegments[common] === toSegments[common]
    ) {
        common++;
    }
    return [
        ...Array.from({ length: fromSegments.length - common }, () => '..'),
        ...toSegments.slice(common),
    ].join('/');
}

function normalize(path: string): string {
    if (path === '') return '.';
    const isAbsolute = path.startsWith('/');
    const hasTrailingSlash = path.endsWith('/');
    const joined = normalizeSegments(path, isAbsolute).join('/');
    if (isAbsolute) return `/${joined}${joined !== '' && hasTrailingSlash ? '/' : ''}`;
    if (joined === '') return hasTrailingSlash ? './' : '.';
    return hasTrailingSlash ? `${joined}/` : joined;
}

/** a path’s segments with `.` and `..` resolved, as Node’s normalize does */
function normalizeSegments(path: string, isAbsolute: boolean): Array<string> {
    const segments: Array<string> = [];
    for (const segment of path.split('/')) {
        if (segment === '' || segment === '.') continue;
        if (segment === '..') {
            if (segments.length > 0 && segments.at(-1) !== '..') {
                segments.pop();
            } else if (!isAbsolute) {
                segments.push('..');
            }
            continue;
        }
        segments.push(segment);
    }
    return segments;
}

function resolve(...paths: Array<string>): string {
    let resolved = '';
    for (let index = paths.length - 1; index >= 0; index--) {
        const path = paths[index]!;
        if (path === '') continue;
        resolved = resolved === '' ? path : `${path}/${resolved}`;
        if (path.startsWith('/')) break;
    }
    return `/${normalizeSegments(resolved, true).join('/')}`;
}

export default { basename, join, relative, sep };
