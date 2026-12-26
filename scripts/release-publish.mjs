// Publishes every package whose version isn’t on npm yet, tags each one’s release
// commit, and pushes. Run it as `bun pub`, after `bun ver`.
//
// It’s safe to run again after a failure: it publishes only what is still missing,
// and pushes the tags of both runs.

import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { assertNotBehindUpstream } from './release-upstream.mjs';

if (process.argv.length > 2) {
    console.error('Usage: node ./scripts/release-publish.mjs');
    process.exit(1);
}

const CHANGESET_BIN = fileURLToPath(import.meta.resolve('@changesets/cli/bin.js'));
// npm’s error codes for having no token, and for one that has expired
const LOGGED_OUT_CODES = ['ENEEDAUTH', 'E401'];

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

function ensureNPMSession() {
    const { error, status, stderr, stdout } = spawnSync('npm', ['whoami', '--json'], {
        encoding: 'utf8',
    });
    if (error) throw error;
    if (status === 0) return;

    const output = stdout + stderr;
    if (!LOGGED_OUT_CODES.some((code) => output.includes(code))) {
        console.error(`Couldn’t check the npm session:\n${output}`);
        process.exit(1);
    }

    console.log('No active npm session, so logging in first.');
    const loginStatus = run('npm', ['login']);
    if (loginStatus !== 0) process.exit(loginStatus);
}

// Tags from an earlier run that failed before pushing, whose commits a rebase has
// since replaced. Tags already on the remote stay where they are.
function findStrandedTags() {
    const pushed = new Set(
        git('ls-remote', '--tags', '--refs', 'origin')
            .split('\n')
            .map((line) => line.split('\trefs/tags/')[1]),
    );
    const current = new Set(
        git('ls-files', 'packages/*/package.json')
            .split('\n')
            .map((file) => JSON.parse(readFileSync(file, 'utf8')))
            .map(({ name, version }) => `${name}@${version}`),
    );
    return git('tag', '--no-merged', 'HEAD', '--format=%(refname:strip=2)')
        .split('\n')
        .filter((tag) => current.has(tag) && !pushed.has(tag));
}

// the commit that set the package’s version, which isn’t HEAD when several
// packages are released together or something landed after the release commit
function findReleaseCommit(tag) {
    const version = tag.slice(tag.lastIndexOf('@') + 1);
    const name = tag.slice(0, tag.lastIndexOf('@'));
    const manifest = git('ls-files', 'packages/*/package.json')
        .split('\n')
        .find((file) => JSON.parse(readFileSync(file, 'utf8')).name === name);
    return git(
        'log',
        '-1',
        '--format=%H',
        `-G"version": "${version.replaceAll('.', '\\.')}"`,
        '--',
        manifest,
    );
}

function run(command, args, options) {
    const { error, status } = spawnSync(command, args, { stdio: 'inherit', ...options });
    if (error) throw error;
    return status ?? 1;
}

// dist has to include the commits that the rebase brings in
assertNotBehindUpstream('bun run build && bun pub');
ensureNPMSession();

const reportDir = mkdtempSync(path.join(tmpdir(), 'release-publish-'));
const report = path.join(reportDir, 'report.ndjson');
const publishStatus = run(process.execPath, [CHANGESET_BIN, 'publish'], {
    env: { ...process.env, CHANGESETS_OUTPUT: report },
});
const tags = existsSync(report)
    ? readFileSync(report, 'utf8')
          .split('\n')
          .filter(Boolean)
          .map((line) => JSON.parse(line))
          .filter(({ type }) => type === 'git-tag')
          .map(({ tag }) => tag)
    : [];
rmSync(reportDir, { recursive: true });

// Changesets tags HEAD. This runs even if a package failed to publish, since the
// ones that succeeded are tagged and a second run won’t tag them again.
for (const tag of [...tags, ...findStrandedTags()]) {
    const commit = findReleaseCommit(tag);
    if (commit === '' || commit === git('rev-parse', `${tag}^{commit}`)) continue;
    // annotated, since `git push --follow-tags` skips lightweight tags
    git('tag', '--force', '--annotate', '--message', tag, tag, commit);
}

if (publishStatus !== 0) process.exit(publishStatus);

process.exit(run('git', ['push', '--follow-tags']));
