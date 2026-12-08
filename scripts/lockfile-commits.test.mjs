import { execFileSync } from 'node:child_process';
import {
    chmodSync,
    copyFileSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

const roots = [];

afterEach(() => {
    for (const root of roots.splice(0)) rmSync(root, { force: true, recursive: true });
});

// for the tests’ git calls and the script’s alike: the user’s own git config
// (colour, signing, hooks, an unreadable global ignore file) must not decide
// the outcome
const GIT_ENV = {
    ...process.env,
    GIT_AUTHOR_EMAIL: 'test@example.com',
    GIT_AUTHOR_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.com',
    GIT_COMMITTER_NAME: 'Test',
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
};

const git = (root, ...args) =>
    execFileSync('git', args, {
        cwd: root,
        encoding: 'utf8',
        env: GIT_ENV,
    });

// bun.lock in the layout the script reads: one line per package, a blank
// line between entries, a trailing comma after the last member of every
// object. A tuple given as a string is written verbatim.
function lockfile(packages) {
    const entries = Object.entries(packages).map(
        ([key, tuple]) =>
            `    ${JSON.stringify(key)}: ${typeof tuple === 'string' ? tuple : JSON.stringify(tuple)},`,
    );
    return [
        '{',
        '  "lockfileVersion": 2,',
        '  "configVersion": 1,',
        '  "workspaces": {',
        '    "": {',
        '      "name": "repo",',
        '      "dependencies": {',
        '        "esbuild": "^0.25.0",',
        '        "transformer": "^1.0.0",',
        '      },',
        '    },',
        '  },',
        '  "packages": {',
        entries.join('\n\n'),
        '  }',
        '}',
        '',
    ].join('\n');
}

// A repo whose HEAD holds `before` as bun.lock, with `after` written over it
// the way a regenerated lockfile is, and a copy of the script and its import
// at the paths they run from
function createRepo({ after, before }) {
    const root = mkdtempSync(join(tmpdir(), 'lockfile-commits-'));
    roots.push(root);
    mkdirSync(join(root, 'scripts'));
    for (const file of ['bun-lock.mjs', 'lockfile-commits.mjs']) {
        copyFileSync(new URL(`./${file}`, import.meta.url), join(root, 'scripts', file));
    }
    git(root, 'init', '-q');
    writeFileSync(join(root, 'bun.lock'), lockfile(before));
    git(root, 'add', 'bun.lock');
    git(root, 'commit', '-q', '-m', 'Initial');
    writeFileSync(join(root, 'bun.lock'), lockfile(after));
    return root;
}

const run = (root, ...args) =>
    execFileSync('bun', ['scripts/lockfile-commits.mjs', ...args], {
        cwd: root,
        encoding: 'utf8',
        env: GIT_ENV,
    });

const commitTitles = (root) =>
    git(root, 'log', '--format=%s', 'HEAD~2..HEAD').trim().split('\n');

const stripped = {
    '@oxc/binding-linux-x64-gnu': [
        '@oxc/binding-linux-x64-gnu@0.127.0',
        '',
        { cpu: 'x64', os: 'linux' },
        'sha512-a',
    ],
    esbuild: [
        'esbuild@0.25.0',
        '',
        { optionalDependencies: { '@oxc/binding-linux-x64-gnu': '0.127.0' } },
        'sha512-b',
    ],
    transformer: ['transformer@1.0.0', '', {}, 'sha512-c'],
};
const recorded = {
    ...stripped,
    '@oxc/binding-linux-x64-gnu': [
        '@oxc/binding-linux-x64-gnu@0.127.0',
        '',
        { cpu: 'x64', libc: 'glibc', os: 'linux' },
        'sha512-a',
    ],
    esbuild: [
        'esbuild@0.25.0',
        '',
        {
            hasInstallScript: true,
            optionalDependencies: { '@oxc/binding-linux-x64-gnu': '0.127.0' },
        },
        'sha512-b',
    ],
};

describe('lockfile-commits', () => {
    // A regeneration after Bun 1.4.0–1.4.3 wrote the lockfile brings back the
    // metadata it dropped, at versions that didn’t change. A bump that also
    // gains metadata (transformer here) is still a bump.
    it('records metadata at unchanged versions in one commit of its own, apart from the bumps', () => {
        const root = createRepo({
            after: {
                ...recorded,
                transformer: [
                    'transformer@1.1.0',
                    '',
                    { hasInstallScript: true },
                    'sha512-d',
                ],
            },
            before: stripped,
        });

        const plan = run(root);
        expect(plan).toContain('3 changed lockfile entries -> 2 commits');
        expect(plan).toContain('Record libc and install-script metadata in bun.lock');
        expect(plan).toContain('Bump transformer to 1.1.0');
        expect(plan).not.toContain('Bump esbuild');

        run(root, '--commit');
        expect(commitTitles(root).toSorted()).toEqual([
            'Bump transformer to 1.1.0',
            'Record libc and install-script metadata in bun.lock',
        ]);
        expect(readFileSync(join(root, 'bun.lock'), 'utf8')).toBe(
            git(root, 'show', 'HEAD:bun.lock'),
        );
        const metadataCommit = git(
            root,
            'log',
            '--format=%H',
            '--grep=^Record',
            '-1',
        ).trim();
        const changedLines = git(root, 'show', '--format=', metadataCommit)
            .split('\n')
            .filter((line) => /^\+ {4}"/.test(line));
        expect(changedLines).toEqual([
            expect.stringContaining('"@oxc/binding-linux-x64-gnu"'),
            expect.stringContaining('"esbuild"'),
        ]);
    });

    // the shape of a lockfile Bun 1.4.0–1.4.3 wrote, against one Bun 1.4.4 wrote
    it('names a commit that only drops metadata for what it does', () => {
        const root = createRepo({ after: stripped, before: recorded });

        expect(run(root)).toContain(
            'Drop libc and install-script metadata from bun.lock',
        );
    });

    // Neither Record nor Drop fits two shapes: entries that went opposite
    // ways, and a field whose value changed (a build relabeled glibc to musl).
    // Each reaches the fallback title by its own path.
    it.each([
        {
            after: { ...stripped, esbuild: recorded.esbuild },
            before: {
                ...stripped,
                '@oxc/binding-linux-x64-gnu': recorded['@oxc/binding-linux-x64-gnu'],
            },
            shape: 'one entry gaining a field and another losing one',
        },
        {
            after: {
                ...recorded,
                '@oxc/binding-linux-x64-gnu': [
                    '@oxc/binding-linux-x64-gnu@0.127.0',
                    '',
                    { cpu: 'x64', libc: 'musl', os: 'linux' },
                    'sha512-a',
                ],
            },
            before: recorded,
            shape: 'a field whose value changed',
        },
    ])('names a commit for $shape as an update', ({ after, before }) => {
        const root = createRepo({ after, before });

        expect(run(root)).toContain(
            'Update libc and install-script metadata in bun.lock',
        );
    });

    // the metadata commit takes an entry only when nothing else on its line
    // changed: an entry at the same version with another integrity hash is a
    // change of its own, and stays one
    it('keeps any other change at an unchanged version out of the metadata commit', () => {
        const root = createRepo({
            after: {
                ...recorded,
                transformer: ['transformer@1.0.0', '', {}, 'sha512-e'],
            },
            before: stripped,
        });

        const plan = run(root);
        expect(plan).toContain('3 changed lockfile entries -> 2 commits');
        expect(plan).toMatch(/\. Update transformer {2}\[/);
    });

    // A hook has nothing to check in a commit that touches bun.lock alone, and
    // a plan can run to dozens of them. A hook that fails for a reason already
    // on the branch would otherwise stop the run partway.
    it('commits without running the repository’s hooks', () => {
        const root = createRepo({
            after: {
                ...stripped,
                transformer: ['transformer@1.1.0', '', {}, 'sha512-d'],
            },
            before: stripped,
        });
        const hook = join(root, '.git/hooks/pre-commit');
        writeFileSync(hook, '#!/bin/sh\nexit 1\n');
        chmodSync(hook, 0o755);

        run(root, '--commit');
        expect(git(root, 'log', '-1', '--format=%s').trim()).toBe(
            'Bump transformer to 1.1.0',
        );
    });

    // a regeneration can lower a version (a release pulled from the registry),
    // and the plan is read for exactly that
    it('titles a lower version as a downgrade', () => {
        const root = createRepo({
            after: {
                ...stripped,
                transformer: ['transformer@1.0.0', '', {}, 'sha512-c'],
            },
            before: {
                ...stripped,
                transformer: ['transformer@1.1.0', '', {}, 'sha512-d'],
            },
        });

        const plan = run(root);
        expect(plan).toContain('Downgrade transformer to 1.0.0');
        expect(plan).toContain('commit 1 lowers transformer: 1.1.0 -> 1.0.0');
        expect(plan).not.toContain('Bump');
    });

    // the plan lists a commit’s leaders only, so a transitive entry that went
    // down inside a bump’s commit would otherwise show only under --verbose
    it('warns about a lower version inside a bump’s commit', () => {
        const root = createRepo({
            after: {
                ...stripped,
                '@oxc/binding-linux-x64-gnu': [
                    '@oxc/binding-linux-x64-gnu@0.126.0',
                    '',
                    { cpu: 'x64', os: 'linux' },
                    'sha512-e',
                ],
                esbuild: [
                    'esbuild@0.26.0',
                    '',
                    { optionalDependencies: { '@oxc/binding-linux-x64-gnu': '0.126.0' } },
                    'sha512-f',
                ],
            },
            before: stripped,
        });

        const plan = run(root);
        expect(plan).toContain('Bump esbuild to 0.26.0 (and transitive deps)');
        expect(plan).toContain(
            'commit 1 lowers @oxc/binding-linux-x64-gnu: 0.127.0 -> 0.126.0',
        );
    });

    // a mismatch the regenerated lockfile has anyway is no step’s doing: it
    // belongs in the closing note, not in a warning no --merge can clear
    it('warns about no step for a mismatch the regenerated lockfile has too', () => {
        const b = ['b@1.0.0', '', {}, 'sha512-b'];
        const root = createRepo({
            after: {
                a: ['a@1.1.0', '', { dependencies: { b: '^2.0.0' } }, 'sha512-a2'],
                b,
            },
            before: {
                a: ['a@1.0.0', '', { dependencies: { b: '^1.0.0' } }, 'sha512-a1'],
                b,
            },
        });

        const plan = run(root);
        expect(plan).not.toContain('leaves a new mismatch');
        expect(plan).toContain(
            'the regenerated lockfile itself has 1 dependency mismatch',
        );
    });

    // an entry joins the metadata commit for a change to libc or
    // hasInstallScript, not for one its JSON round trip happens to hide, such
    // as a Bun release that spaces an inline value differently
    it('keeps an entry whose metadata fields didn’t change out of the metadata commit', () => {
        const root = createRepo({
            after: { ...stripped, c: '["c@1.0.0", "", { }, "sha512-c"]' },
            before: { ...stripped, c: '["c@1.0.0", "", {}, "sha512-c"]' },
        });

        const plan = run(root);
        expect(plan).not.toContain('install-script metadata');
        expect(plan).toMatch(/\. Update c {2}\[/);
    });

    // a string can hold what reads as a trailing comma outside one: an entry
    // whose only other change is inside such a string is still a change
    it('keeps a change inside a string out of the metadata commit', () => {
        const root = createRepo({
            after: {
                ...recorded,
                transformer: [
                    'transformer@1.0.0',
                    '',
                    { bin: { t: 'bin/t ]' } },
                    'sha512-c',
                ],
            },
            before: {
                ...stripped,
                transformer: [
                    'transformer@1.0.0',
                    '',
                    { bin: { t: 'bin/t, ]' } },
                    'sha512-c',
                ],
            },
        });

        const plan = run(root);
        expect(plan).toContain('3 changed lockfile entries -> 2 commits');
        expect(plan).toMatch(/\. Update transformer {2}\[/);
    });

    // Bun writes a platform list on one line, with a trailing comma after its
    // last item, as on a binary built for several platforms
    it('reads an entry that lists several platforms', () => {
        const binding =
            '["@oxc/binding-linux-arm@0.127.0", "", { "os": [ "linux", "android", ], "cpu": "arm" }, "sha512-f"]';
        const root = createRepo({
            after: {
                ...stripped,
                '@oxc/binding-linux-arm': binding,
                transformer: ['transformer@1.1.0', '', {}, 'sha512-d'],
            },
            before: { ...stripped, '@oxc/binding-linux-arm': binding },
        });

        expect(run(root)).toContain('Bump transformer to 1.1.0');
    });

    // --merge joins two or more changed entries, so a spec that names one key,
    // or a key that isn’t a changed entry, is an error
    it.each([
        ['transformer', /expects two or more keys/],
        ['nope', /expects two or more keys/],
        ['nope,transformer', /"nope" is not a changed lockfile entry/],
    ])('refuses --merge %s', (value, message) => {
        const root = createRepo({
            after: {
                ...stripped,
                transformer: ['transformer@1.1.0', '', {}, 'sha512-d'],
            },
            before: stripped,
        });

        expect(() => run(root, '--merge', value)).toThrow(message);
    });

    // AGENTS.md documents both flags for adjusting a plan, and either can put a
    // bump in one commit with the metadata entries, which changed no version
    it.each([
        ['--merge', '@oxc/binding-linux-x64-gnu,transformer'],
        ['--merge', 'transformer,@oxc/binding-linux-x64-gnu'],
        ['--assign', 'transformer=esbuild'],
    ])('names a commit that %s %s puts metadata in by its bump', (flag, value) => {
        const root = createRepo({
            after: {
                ...recorded,
                transformer: ['transformer@1.1.0', '', {}, 'sha512-d'],
            },
            before: stripped,
        });

        const plan = run(root, flag, value);
        expect(plan).toContain('3 changed lockfile entries -> 1 commit');
        expect(plan).toContain('Bump transformer to 1.1.0 (and transitive deps)');
    });
});
