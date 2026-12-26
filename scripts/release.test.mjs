import { execFile, execFileSync } from 'node:child_process';
import {
    chmodSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { afterAll, describe, expect, it } from 'vitest';

const roots = [];

afterAll(() => {
    for (const root of roots) rmSync(root, { force: true, recursive: true });
});

// the user’s own git config (signing, hooks, colour) must not decide the outcome
const ENV = {
    ...process.env,
    GIT_AUTHOR_EMAIL: 'test@example.com',
    GIT_AUTHOR_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.com',
    GIT_COMMITTER_NAME: 'Test',
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
};

// Stands in for npm, and so for the registry. State lives in the files beside it:
// `session` exists while logged in, `published` lists name@version lines, `calls`
// logs each command, `offline` breaks whoami, and `reject` names a package whose
// publish fails.
const NPM_STUB = `#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const file = (name) => path.join(__dirname, name);
const read = (name) => (fs.existsSync(file(name)) ? fs.readFileSync(file(name), 'utf8') : '');
const [command, ...args] = process.argv.slice(2);
fs.appendFileSync(file('calls'), command + '\\n');
const fail = (code) => {
    console.log(JSON.stringify({ error: { code, summary: code, detail: '' } }));
    process.exit(1);
};
if (command === 'whoami') {
    if (fs.existsSync(file('offline'))) fail('ENOTFOUND');
    if (!fs.existsSync(file('session'))) fail('E401');
    console.log('"tester"');
} else if (command === 'login') {
    fs.writeFileSync(file('session'), '');
} else if (command === 'info') {
    const versions = read('published').split('\\n').filter((line) => line.startsWith(args[0] + '@'))
        .map((line) => line.slice(args[0].length + 1));
    if (versions.length === 0) fail('E404');
    console.log(JSON.stringify({ versions, 'dist-tags': { latest: versions.at(-1) } }));
} else if (command === 'publish') {
    if (!fs.existsSync(file('session'))) fail('ENEEDAUTH');
    const { name, version } = JSON.parse(fs.readFileSync('package.json', 'utf8'));
    if (read('reject') === name) fail('E403');
    fs.appendFileSync(file('published'), name + '@' + version + '\\n');
}
`;

// asynchronous so that the tests, which mostly wait on child processes, overlap
const spawnAsync = (command, args, options) =>
    promisify(execFile)(command, args, options).then(
        ({ stderr, stdout }) => ({ output: stdout + stderr, status: 0 }),
        ({ code, stderr, stdout }) => ({ output: stdout + stderr, status: code }),
    );

// a repo of three packages, where `form` depends on `input`, and `colors` on
// nothing, pushed to a bare remote beside it
async function createRepo({ build = 'true', changesets, check = 'true', files = {} }) {
    const base = mkdtempSync(join(tmpdir(), 'release-'));
    roots.push(base);
    const root = join(base, 'repo');
    const bin = join(base, 'bin');
    const env = { ...ENV, PATH: `${bin}${delimiter}${process.env.PATH}` };

    const write = (path, content) => {
        mkdirSync(dirname(join(root, path)), { recursive: true });
        writeFileSync(
            join(root, path),
            typeof content === 'string'
                ? content
                : `${JSON.stringify(content, null, 4)}\n`,
        );
    };
    const git = (...args) =>
        execFileSync('git', args, { cwd: root, encoding: 'utf8', env }).trim();

    write('package.json', {
        name: 'repo',
        private: true,
        scripts: { build, check },
        workspaces: ['packages/*'],
    });
    write('.gitignore', 'dist\nnode_modules\n');
    write('.changeset/config.json', { access: 'public', baseBranch: 'main' });
    write('packages/colors/package.json', { name: '@test/colors', version: '1.0.0' });
    write('packages/form/package.json', {
        dependencies: { '@test/input': '^1.0.0' },
        name: '@test/form',
        version: '1.0.0',
    });
    write('packages/input/package.json', { name: '@test/input', version: '1.0.0' });
    for (const [name, content] of Object.entries(changesets)) {
        write(`.changeset/${name}.md`, content);
    }
    for (const [path, content] of Object.entries(files)) write(path, content);

    mkdirSync(bin);
    writeFileSync(join(bin, 'npm'), NPM_STUB);
    chmodSync(join(bin, 'npm'), 0o755);
    writeFileSync(
        join(bin, 'published'),
        ['colors', 'form', 'input'].map((name) => `@test/${name}@1.0.0\n`).join(''),
    );

    await spawnAsync('bun', ['install'], { cwd: root, env });
    execFileSync('git', ['init', '--quiet', '--bare', join(base, 'remote.git')], { env });
    git('init', '--quiet', '--initial-branch=main');
    git('add', '-A');
    git('commit', '--quiet', '-m', 'Initial');
    git('remote', 'add', 'origin', join(base, 'remote.git'));
    git('push', '--quiet', '-u', 'origin', 'main');

    return {
        git,
        // a commit that someone else pushed, which this repo hasn’t fetched
        landUpstream() {
            const tip = git('rev-parse', 'origin/main');
            const commit = git('commit-tree', `${tip}^{tree}`, '-p', tip, '-m', 'Landed');
            git('push', '--quiet', 'origin', `${commit}:refs/heads/main`);
            git('update-ref', 'refs/remotes/origin/main', tip);
        },
        manifestAt: (ref, name) =>
            JSON.parse(git('show', `${ref}:packages/${name}/package.json`)),
        npm: {
            calls: () => readFileSync(join(bin, 'calls'), 'utf8').trim().split('\n'),
            published: () => readFileSync(join(bin, 'published'), 'utf8'),
            set: (name, content = '') => writeFileSync(join(bin, name), content),
            unset: (name) => rmSync(join(bin, name)),
        },
        remoteTags: () => git('ls-remote', '--tags', 'origin'),
        root,
        run(script) {
            const path = fileURLToPath(new URL(`./${script}.mjs`, import.meta.url));
            return spawnAsync('node', [path], { cwd: root, env });
        },
        subjects: () => git('log', '--reverse', '--format=%s').split('\n').slice(1),
        write,
    };
}

const changeset = (bumps, summary) =>
    `---\n${Object.entries(bumps)
        .map(([name, bump]) => `'@test/${name}': ${bump}\n`)
        .join('')}---\n\n${summary}\n`;

describe.concurrent('release-version', { timeout: 60_000 }, () => {
    it('commits a release with its changesets’ titles as the body', async () => {
        const repo = await createRepo({
            changesets: {
                'a-title': changeset(
                    { colors: 'minor' },
                    'Add a palette that is described by a title wrapped\nonto two lines\n\nDetails.',
                ),
                'b-prose': changeset(
                    { colors: 'patch' },
                    '`mix` accepts more, e.g. `none`. A second sentence\nadds detail.',
                ),
            },
        });

        const { output, status } = await repo.run('release-version');

        expect(status, output).toBe(0);
        expect(repo.git('log', '-1', '--format=%B')).toBe(
            [
                'Release @test/colors 1.1.0',
                '',
                '- Add a palette that is described by a title wrapped onto two lines',
                '- `mix` accepts more, e.g. `none`.',
            ].join('\n'),
        );
        expect(repo.subjects()).toHaveLength(1);
        expect(repo.git('status', '--porcelain')).toBe('');
        expect(repo.git('ls-files', '.changeset')).toBe('.changeset/config.json');
        expect(repo.git('show', 'HEAD:bun.lock')).toContain('"version": "1.1.0"');
    });

    it('gives each package its own commit, dependencies first', async () => {
        const repo = await createRepo({
            changesets: {
                // read in name order, so the dependent comes up before its dependency
                'a-form': changeset({ form: 'minor' }, 'Add validation'),
                'b-both': changeset({ colors: 'patch', input: 'major' }, 'Drop CommonJS'),
            },
        });

        const { output, status } = await repo.run('release-version');

        expect(status, output).toBe(0);
        const subjects = repo.subjects();
        expect(subjects.toSorted()).toEqual([
            'Release @test/colors 1.0.1',
            'Release @test/form 1.1.0',
            'Release @test/input 2.0.0',
        ]);
        expect(subjects.indexOf('Release @test/input 2.0.0')).toBeLessThan(
            subjects.indexOf('Release @test/form 1.1.0'),
        );

        const commitOf = (name) =>
            repo.git('log', '-1', '--format=%H', `--grep=^Release @test/${name} `);
        expect(repo.git('log', '-1', '--format=%b', commitOf('form'))).toBe(
            '- Add validation\n- Updated dependencies: @test/input@2.0.0',
        );
        // a release commit holds that release and none of the ones still to come
        expect(repo.manifestAt(commitOf('input'), 'input').version).toBe('2.0.0');
        expect(repo.manifestAt(commitOf('input'), 'form').version).toBe('1.0.0');
        // input 2.0.0 is outside ^1.0.0, which Bun would otherwise fetch from npm
        expect(repo.manifestAt(commitOf('input'), 'form').dependencies).toEqual({
            '@test/input': '^2.0.0',
        });
        expect(repo.git('status', '--porcelain')).toBe('');

        // every commit installs from its own lockfile
        for (const commit of repo.git('rev-list', 'HEAD', '-3').split('\n')) {
            repo.git('checkout', '--quiet', commit);
            const install = await spawnAsync('bun', ['install', '--frozen-lockfile'], {
                cwd: repo.root,
            });
            expect(install.status, install.output).toBe(0);
        }
    });

    it('releases a dependent that has no changeset of its own', async () => {
        const repo = await createRepo({
            changesets: { input: changeset({ input: 'major' }, 'Rename `value`') },
        });

        const { output, status } = await repo.run('release-version');

        expect(status, output).toBe(0);
        expect(repo.subjects()).toEqual([
            'Release @test/input 2.0.0',
            'Release @test/form 1.0.1',
        ]);
        expect(repo.git('log', '-1', '--format=%b')).toBe(
            '- Updated dependencies: @test/input@2.0.0',
        );
    });

    it('carries prerelease state through entering and exiting', async () => {
        const repo = await createRepo({
            changesets: {
                colors: changeset({ colors: 'minor' }, 'Add a palette'),
                input: changeset({ input: 'minor' }, 'Add a prefix'),
            },
            files: { '.changeset/pre.json': { mode: 'pre', tag: 'rc' } },
        });

        const entered = await repo.run('release-version');
        expect(entered.status, entered.output).toBe(0);
        expect(repo.subjects()).toContain('Release @test/colors 1.1.0-rc.0');
        expect(repo.subjects()).toContain('Release @test/input 1.1.0-rc.0');
        expect(existsSync(join(repo.root, '.changeset/pre/colors.md'))).toBe(true);

        repo.write('.changeset/pre.json', { mode: 'exit', tag: 'rc' });
        repo.git('commit', '--quiet', '-am', 'Exit');
        const exited = await repo.run('release-version');
        expect(exited.status, exited.output).toBe(0);
        expect(repo.subjects()).toContain('Release @test/colors 1.1.0');
        expect(repo.subjects()).toContain('Release @test/input 1.1.0');
        expect(repo.git('ls-files', '.changeset')).toBe('.changeset/config.json');
        expect(repo.git('status', '--porcelain')).toBe('');
    });

    it('builds before checking, since packages type-check against each other’s dist', async () => {
        const repo = await createRepo({
            build: 'mkdir dist',
            changesets: { colors: changeset({ colors: 'patch' }, 'Fix') },
            check: 'test -d dist',
        });

        const { output, status } = await repo.run('release-version');

        expect(status, output).toBe(0);
        expect(repo.subjects()).toEqual(['Release @test/colors 1.0.1']);
    });

    it.each([
        ['the build fails', { build: 'exit 1' }],
        ['the checks fail', { check: 'exit 1' }],
        [
            'there are uncommitted changes',
            {},
            (repo) => repo.write('packages/colors/index.js', ''),
        ],
        ['there is nothing to release', { changesets: {} }],
        ['the branch is behind its upstream', {}, (repo) => repo.landUpstream()],
    ])('changes nothing when %s', async (_, options, prepare) => {
        const repo = await createRepo({
            changesets: { colors: changeset({ colors: 'patch' }, 'Fix') },
            ...options,
        });
        prepare?.(repo);
        const before = repo.git('status', '--porcelain');

        expect((await repo.run('release-version')).status).toBe(1);

        expect(repo.subjects()).toEqual([]);
        expect(repo.git('status', '--porcelain')).toBe(before);
    });
});

describe.concurrent('release-publish', { timeout: 60_000 }, () => {
    const versioned = async () => {
        const repo = await createRepo({
            changesets: {
                colors: changeset({ colors: 'minor' }, 'Add a palette'),
                input: changeset({ input: 'minor' }, 'Add a prefix'),
            },
        });
        const { output, status } = await repo.run('release-version');
        expect(status, output).toBe(0);
        return repo;
    };
    const subjectOf = (repo, tag) => repo.git('log', '-1', '--format=%s', tag);

    it('tags each package’s own release commit and pushes the tags', async () => {
        const repo = await versioned();
        // a commit that lands between versioning and publishing gets no tag
        repo.git('commit', '--quiet', '--allow-empty', '-m', 'Unrelated');
        repo.npm.set('session');

        const { output, status } = await repo.run('release-publish');

        expect(status, output).toBe(0);
        expect(repo.npm.published()).toContain('@test/colors@1.1.0');
        expect(repo.npm.published()).toContain('@test/input@1.1.0');
        expect(subjectOf(repo, '@test/colors@1.1.0')).toBe('Release @test/colors 1.1.0');
        expect(subjectOf(repo, '@test/input@1.1.0')).toBe('Release @test/input 1.1.0');
        expect(repo.remoteTags()).toContain('refs/tags/@test/colors@1.1.0');
        expect(repo.remoteTags()).toContain('refs/tags/@test/input@1.1.0');
        expect(repo.git('rev-parse', 'origin/main')).toBe(repo.git('rev-parse', 'HEAD'));
        expect(repo.npm.calls()).not.toContain('login');
    });

    it('logs in first when the npm session is missing or expired', async () => {
        const repo = await versioned();

        const { output, status } = await repo.run('release-publish');

        expect(status, output).toBe(0);
        const calls = repo.npm.calls();
        expect(calls).toContain('login');
        expect(calls.indexOf('login')).toBeLessThan(calls.indexOf('publish'));
    });

    it('stops without logging in when npm can’t be reached', async () => {
        const repo = await versioned();
        repo.npm.set('offline');

        const { output, status } = await repo.run('release-publish');

        expect(status).toBe(1);
        expect(output).toContain('ENOTFOUND');
        expect(repo.npm.calls()).toEqual(['whoami']);
    });

    it('finishes on a second run after one package fails', async () => {
        const repo = await versioned();
        repo.npm.set('session');
        repo.npm.set('reject', '@test/colors');

        expect((await repo.run('release-publish')).status).toBe(1);
        expect(repo.remoteTags()).toBe('');
        expect(repo.git('tag', '--list')).toBe('@test/input@1.1.0');
        expect(subjectOf(repo, '@test/input@1.1.0')).toBe('Release @test/input 1.1.0');

        repo.npm.unset('reject');
        const { output, status } = await repo.run('release-publish');

        expect(status, output).toBe(0);
        expect(subjectOf(repo, '@test/colors@1.1.0')).toBe('Release @test/colors 1.1.0');
        expect(repo.remoteTags()).toContain('refs/tags/@test/colors@1.1.0');
        expect(repo.remoteTags()).toContain('refs/tags/@test/input@1.1.0');
    });

    it.each([
        ['is behind its upstream', (repo) => repo.landUpstream()],
        ['has no upstream', (repo) => repo.git('branch', '--unset-upstream')],
        [
            'can’t fetch its upstream',
            (repo) => repo.git('remote', 'set-url', 'origin', '/nonexistent'),
        ],
    ])('publishes nothing when the branch %s', async (_, prepare) => {
        const repo = await versioned();
        repo.npm.set('session');
        const published = repo.npm.published();
        prepare(repo);

        expect((await repo.run('release-publish')).status).toBe(1);

        expect(repo.npm.published()).toBe(published);
        expect(repo.git('tag', '--list')).toBe('');
    });

    // rebasing rewrites the release commits, including the one the first run tagged
    it('finishes after a rebase between a failed run and the next', async () => {
        const repo = await versioned();
        repo.npm.set('session');
        repo.npm.set('reject', '@test/colors');
        expect((await repo.run('release-publish')).status).toBe(1);
        repo.npm.unset('reject');
        // a current version’s tag that is already pushed stays put, though it’s on a
        // commit outside this branch
        const offBranch = repo.git('commit-tree', 'HEAD^{tree}', '-m', 'Off branch');
        repo.git('tag', '-a', '-m', 'form', '@test/form@1.0.0', offBranch);
        repo.git('push', '--quiet', 'origin', 'refs/tags/@test/form@1.0.0');
        repo.landUpstream();
        repo.git('pull', '--quiet', '--rebase');

        const { output, status } = await repo.run('release-publish');

        expect(status, output).toBe(0);
        for (const name of ['colors', 'input']) {
            const tag = `@test/${name}@1.1.0`;
            expect(repo.remoteTags()).toContain(`refs/tags/${tag}`);
            expect(subjectOf(repo, tag)).toBe(`Release @test/${name} 1.1.0`);
            expect(repo.git('branch', '--contains', tag)).toBe('* main');
        }
        expect(subjectOf(repo, '@test/form@1.0.0')).toBe('Off branch');
    });
});
