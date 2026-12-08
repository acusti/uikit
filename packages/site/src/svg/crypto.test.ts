import { createHash as createNodeHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { createHash } from './crypto.js';

const nodeDigest = (...chunks: Array<string>) => {
    const hash = createNodeHash('sha256');
    for (const chunk of chunks) hash.update(chunk);
    return hash.digest('hex');
};

const digest = (...chunks: Array<string>) => {
    const hash = createHash('sha256');
    for (const chunk of chunks) hash.update(chunk);
    return hash.digest('hex');
};

describe('the browser’s node:crypto', () => {
    it('digests SHA-256 as Node does', () => {
        const inputs = [
            '',
            'abc',
            'src/shapes/triangle.svg',
            // the padding boundaries: 55 bytes fit one block with the
            // length, 56 need a second, 64 fill one exactly
            'a'.repeat(55),
            'a'.repeat(56),
            'a'.repeat(63),
            'a'.repeat(64),
            'a'.repeat(1000),
            // multi-byte UTF-8, which a file name can hold
            'icônes/flèche.svg',
            '图标/箭头.svg',
            '😀.svg',
        ];
        for (const input of inputs) {
            expect([input, digest(input)]).toEqual([input, nodeDigest(input)]);
        }
    });

    it('digests every update together, as Node does', () => {
        expect(digest('icons/', 'arrow', '.svg')).toBe(nodeDigest('icons/arrow.svg'));
        expect(digest('', '')).toBe(nodeDigest(''));
    });

    it('names what it can’t do', () => {
        expect(() => createHash('md5')).toThrow(/only has sha256/);
    });
});
