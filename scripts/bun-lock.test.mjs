import { describe, expect, it } from 'vitest';

import { parseBunLock } from './bun-lock.mjs';

describe('parseBunLock', () => {
    it.each([
        {
            // every lockfile closes its objects and arrays this way
            expected: {
                packages: { a: ['a@1.0.0', '', {}, 'sha512-a'] },
                workspaces: [''],
            },
            input: '{\n  "workspaces": [\n    "",\n  ],\n  "packages": {\n    "a": ["a@1.0.0", "", {}, "sha512-a"],\n  },\n}\n',
            shape: 'a multi-line object and array with trailing commas',
        },
        {
            // the shape Bun gives a binary built for several platforms
            expected: [
                'b@1.0.0',
                '',
                { cpu: 'arm', os: ['linux', 'android'] },
                'sha512-b',
            ],
            input: '["b@1.0.0", "", { "os": [ "linux", "android", ], "cpu": "arm" }, "sha512-b"]',
            shape: 'a platform list on one line',
        },
        {
            // why strings are matched before commas
            expected: { bin: 'bin/t, ]' },
            input: '{ "bin": "bin/t, ]", }',
            shape: 'a comma before a bracket inside a string',
        },
        {
            // why the string pattern steps over escapes: a bare [^"]* would end
            // the string at the escaped quote and strip the comma after it
            expected: { bin: 'x", ]y' },
            input: '{ "bin": "x\\", ]y", }',
            shape: 'an escaped quote followed by a comma and bracket inside a string',
        },
    ])('parses $shape', ({ expected, input }) => {
        expect(parseBunLock(input)).toEqual(expected);
    });
});
