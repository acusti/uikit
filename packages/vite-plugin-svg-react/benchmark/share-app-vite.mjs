import assert from 'node:assert/strict';
import { existsSync, lstatSync, readlinkSync, renameSync, symlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(process.argv[2] ?? '.');
const app = createRequire(path.join(repo, 'packages/main/package.json'));
const target = path.dirname(app.resolve('vite/package.json'));
const peer = path.join(here, 'node_modules/vite');
if (lstatSync(peer).isSymbolicLink()) {
    assert.equal(
        readlinkSync(peer),
        target,
        'Existing Vite link points at a different app',
    );
} else {
    const original = path.join(here, 'node_modules/vite-standalone');
    assert.equal(existsSync(original), false, 'Standalone Vite backup already exists');
    renameSync(peer, original);
    symlinkSync(target, peer, 'dir');
}
console.log(`Benchmark plugins now share the app’s Vite: ${target}`);
