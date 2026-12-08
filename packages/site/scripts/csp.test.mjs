import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import {
    getContentSecurityPolicy,
    getHeadersFile,
    getInlineScripts,
    getScriptHash,
} from './csp.mjs';

const hash = (text) =>
    `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`;

describe('getInlineScripts', () => {
    it('finds each inline script’s exact text, and skips those with a src', () => {
        const html = `<html><head><script type="module" src="/assets/entry.js" async=""></script>
<script>requestAnimationFrame(function(){$RT=performance.now()});</script></head>
<body><script id="x">
  $RC("B:0", "S:0");
</script><script></script><script src='/classic.js'></script></body></html>`;
        expect(getInlineScripts(html)).toEqual([
            'requestAnimationFrame(function(){$RT=performance.now()});',
            '\n  $RC("B:0", "S:0");\n',
        ]);
    });

    it('finds none in a page without scripts', () => {
        expect(
            getInlineScripts('<!DOCTYPE html><html><body><p>Hi</p></body></html>'),
        ).toEqual([]);
    });
});

describe('getScriptHash', () => {
    it('gives the hash a browser asks for to allow the script', () => {
        // as Chrome’s CSP violation for React’s inline script reports it
        expect(
            getScriptHash('requestAnimationFrame(function(){$RT=performance.now()});'),
        ).toBe("'sha256-7mu4H06fwDCjmnxxr/xNHyuQC6pLTHr4M2E4jXw5WZs='");
    });

    // a browser hashes the script’s exact text, so its whitespace and
    // non-ASCII characters count
    it('hashes the text as UTF-8, whitespace and all', () => {
        expect(getScriptHash(' x()\n')).not.toBe(getScriptHash('x()'));
        expect(getScriptHash('“é”')).toBe(
            `'sha256-${createHash('sha256').update(Buffer.from('“é”', 'utf8')).digest('base64')}'`,
        );
    });
});

describe('getContentSecurityPolicy', () => {
    it('allows each inline script any page holds, once, in a stable order', () => {
        const policy = getContentSecurityPolicy([
            '<script>b()</script><script>a()</script>',
            '<script>a()</script>',
            '<p>no scripts</p>',
        ]);
        const scriptSrc = policy
            .split('; ')
            .find((part) => part.startsWith('script-src'));
        expect(scriptSrc).toBe(
            `script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval' ${[hash('a()'), hash('b()')].sort().join(' ')}`,
        );
    });

    it('allows no inline script when no page has one', () => {
        expect(getContentSecurityPolicy(['<p>Hi</p>'])).toContain(
            "script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval';",
        );
    });
});

describe('getHeadersFile', () => {
    it('sends the policy with each path, as Netlify’s _headers format has it', () => {
        expect(getHeadersFile(['/', '/packages/dropdown/', '/404.html'], 'POLICY')).toBe(
            '/\n  Content-Security-Policy: POLICY\n\n/packages/dropdown/\n  Content-Security-Policy: POLICY\n\n/404.html\n  Content-Security-Policy: POLICY\n',
        );
    });
});
