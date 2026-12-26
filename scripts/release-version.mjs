// Versions every package that has a pending changeset, and commits each one as
// `Release <package> <version>`. Run it as `bun ver`.
//
// `changeset version` writes all of the releases at once, so this script takes
// its result apart and commits it package by package, with dependencies before
// their dependents. Each commit has a bun.lock that matches its manifests.
// `bun pub` (release-publish.mjs) later tags each package’s own commit.

import { execFileSync, spawnSync } from 'node:child_process';
import {
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { assertNotBehindUpstream } from './release-upstream.mjs';

if (process.argv.length > 2) {
    console.error('Usage: node ./scripts/release-version.mjs');
    process.exit(1);
}

const CHANGESET_BIN = fileURLToPath(import.meta.resolve('@changesets/cli/bin.js'));
const DEPENDENCY_FIELDS = [
    'dependencies',
    'devDependencies',
    'optionalDependencies',
    'peerDependencies',
];

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
const readManifest = (dir) =>
    JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'));

function assertCleanTree() {
    const changes = git('status', '--porcelain');
    if (changes === '') return;
    console.error(`Commit or stash these changes before versioning:\n${changes}`);
    process.exit(1);
}

function getRange(manifest, name) {
    const field = DEPENDENCY_FIELDS.find((key) => manifest[key]?.[name] != null);
    return field == null ? null : manifest[field][name];
}

function readReleasePlan() {
    const dir = mkdtempSync(path.join(tmpdir(), 'release-plan-'));
    const file = path.join(dir, 'plan.json');
    try {
        run(process.execPath, [CHANGESET_BIN, 'status', '--output', file]);
        return JSON.parse(readFileSync(file, 'utf8'));
    } finally {
        rmSync(dir, { recursive: true });
    }
}

function run(command, args) {
    const { error, status } = spawnSync(command, args, { stdio: 'inherit' });
    if (error) throw error;
    if (status !== 0) process.exit(status ?? 1);
}

function sortDependenciesFirst(releases) {
    const sorted = new Set();
    const visited = new Set();
    const visit = (release) => {
        if (visited.has(release)) return;
        visited.add(release);
        for (const other of releases) {
            if (getRange(release.manifest, other.name) != null) visit(other);
        }
        sorted.add(release);
    };
    releases.forEach(visit);
    return [...sorted];
}

// the first sentence of a changeset’s first paragraph, which is all of it if the
// changeset opens with a title
function getTitle({ summary }) {
    const paragraph = summary
        .trim()
        .split(/\n\s*\n/)[0]
        .replace(/\s+/g, ' ');
    return (
        paragraph.match(/^.*?(?<!\b(?:e\.g|i\.e|vs))[.!?](?= [\p{Lu}`])/u)?.[0] ??
        paragraph
    );
}

// takes the changes out of the working tree, and returns each path’s new content
// (null for a deleted file)
function takeChanges() {
    const entries = git(
        'status',
        '--porcelain',
        '-z',
        '--no-renames',
        '--untracked-files=all',
    )
        .split('\0')
        .filter(Boolean)
        .map((entry) => ({ file: entry.slice(3), status: entry.slice(0, 2) }));
    const changes = new Map(
        entries.map(({ file, status }) => [
            file,
            status.includes('D') ? null : readFileSync(file),
        ]),
    );
    for (const { file, status } of entries) {
        if (status === '??') rmSync(file);
        else git('restore', '--', file);
    }
    return changes;
}

function writeChange(file, content) {
    if (content == null) {
        rmSync(file);
        return;
    }
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, content);
}

assertCleanTree();
assertNotBehindUpstream('bun ver');

const plan = readReleasePlan();
const dirs = new Map(
    readdirSync('packages', { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => `packages/${entry.name}`)
        .filter((dir) => readdirSync(dir).includes('package.json'))
        .map((dir) => [readManifest(dir).name, dir]),
);
const releases = sortDependenciesFirst(
    plan.releases
        .filter(({ type }) => type !== 'none')
        .map(({ name, newVersion, oldVersion }) => {
            const dir = dirs.get(name);
            return { dir, manifest: readManifest(dir), name, newVersion, oldVersion };
        }),
);

if (releases.length === 0) {
    console.error('No pending changesets, so there is nothing to release.');
    process.exit(1);
}

console.log('\nTo be released:');
for (const { name, newVersion, oldVersion } of releases) {
    console.log(`  ${name} ${oldVersion} → ${newVersion}`);
}

// the checks need every package’s dist, which is where the others’ types come from
run('bun', ['run', 'build']);
run('bun', ['run', 'check']);

// building and checking take long enough for someone to have edited a file meanwhile
assertCleanTree();

const start = git('rev-parse', 'HEAD').trim();
process.on('exit', (code) => {
    if (code === 0) return;
    console.error(
        `\nVersioning stopped partway. To undo it, run:\n  git reset --hard ${start} && git clean -fd .changeset packages`,
    );
});

run(process.execPath, [CHANGESET_BIN, 'version']);

const changes = takeChanges();

// A changeset can name several packages. It stays pending until the last of them
// is released.
const ownerByChangeset = new Map();
for (const { name } of releases) {
    for (const { id, releases: named } of plan.changesets) {
        if (named.some((release) => release.name === name)) {
            ownerByChangeset.set(path.posix.basename(id), name);
        }
    }
}

function getOwner(file) {
    if (file.startsWith('.changeset/')) {
        return ownerByChangeset.get(path.posix.basename(file, '.md'));
    }
    return releases.find(({ dir }) => file.startsWith(`${dir}/`))?.name;
}

for (const [index, { dir, manifest, name, newVersion }] of releases.entries()) {
    const upcoming = releases.slice(index + 1);

    // the last release takes whatever belongs to no package, such as pre.json
    for (const [file, content] of changes) {
        if (upcoming.length === 0 || getOwner(file) === name) {
            writeChange(file, content);
            changes.delete(file);
        }
    }

    // Dependents move to the new version’s range in this commit rather than their
    // own. If it’s outside their old range, `bun install` would otherwise add the
    // previous version to the lockfile from the registry.
    for (const dependent of upcoming) {
        const file = `${dependent.dir}/package.json`;
        const target = JSON.parse(changes.get(file));
        const current = readManifest(dependent.dir);
        for (const field of DEPENDENCY_FIELDS) {
            if (target[field]?.[name] == null) continue;
            current[field][name] = target[field][name];
        }
        writeFileSync(file, `${JSON.stringify(current, null, 4)}\n`);
    }

    run('bun', ['install']);

    const released = readManifest(dir);
    const updated = releases.filter(
        (other) => getRange(released, other.name) !== getRange(manifest, other.name),
    );
    const bullets = plan.changesets
        .filter(({ releases: named }) =>
            named.some((release) => release.name === name && release.type !== 'none'),
        )
        .map((changeset) => `- ${getTitle(changeset)}`);
    if (updated.length > 0) {
        bullets.push(
            `- Updated dependencies: ${updated
                .map((other) => `${other.name}@${other.newVersion}`)
                .join(', ')}`,
        );
    }

    git('add', '--all');
    execFileSync('git', ['commit', '--quiet', '--file=-'], {
        input: `Release ${name} ${newVersion}\n\n${bullets.join('\n')}\n`,
        stdio: ['pipe', 'inherit', 'inherit'],
    });
}

console.log('\nCommitted:');
console.log(git('log', '--reverse', '--format=  %h %s', `${start}..HEAD`));
console.log('Publish with `bun pub`.');
