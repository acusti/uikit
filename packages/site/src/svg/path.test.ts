import { posix } from 'node:path';

import { describe, expect, it } from 'vitest';

import path from './path.js';

// Node, run from `/`, is what the stand-in has to match: the cwd is the only
// thing Node’s posix functions read from outside their arguments
const node = {
    ...posix,
    relative: (from: string, to: string) =>
        posix.relative(posix.resolve('/', from), posix.resolve('/', to)),
};

describe('the browser’s node:path', () => {
    // what getIdPrefix could pass: absolute and relative roots and files, `.`
    // and `..` segments, trailing and doubled slashes, and empty strings,
    // which Node reads as the cwd
    const PATHS = [
        '',
        '.',
        '..',
        '/',
        '//',
        'a',
        'a/',
        'a//b',
        './a/../b',
        '../a',
        '../../a/b',
        '/a/b/c',
        '/a/b/c/',
        '/a/./b/../c',
        '/../a',
        '/a/b/c.svg',
        '/a/b.d/c.svg',
        'icons/small/arrow.svg',
        '/pasted.svg',
    ];

    it('joins as Node does', () => {
        for (const a of PATHS) {
            for (const b of PATHS) {
                expect([a, b, path.join(a, b)]).toEqual([a, b, node.join(a, b)]);
            }
        }
        expect(path.join()).toBe(node.join());
    });

    it('relativizes as Node run from / does', () => {
        for (const from of PATHS) {
            for (const to of PATHS) {
                expect([from, to, path.relative(from, to)]).toEqual([
                    from,
                    to,
                    node.relative(from, to),
                ]);
            }
        }
    });

    it('takes base names as Node does', () => {
        for (const value of PATHS) {
            expect([value, path.basename(value)]).toEqual([value, node.basename(value)]);
        }
    });
    it('separates with a slash', () => {
        expect(path.sep).toBe(posix.sep);
    });
});
