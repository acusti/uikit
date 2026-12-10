// runs the repo’s checks in one go, for use after `bun run build` when
// preparing a release
//
// Every check runs even if an earlier one fails, so a single run lists
// everything that needs fixing. Exits non-zero if any check failed.

import { spawn } from 'node:child_process';

if (process.argv.length > 2) {
    console.error('Usage: node ./scripts/check.mjs');
    process.exit(1);
}

// `vitest run` rather than the `test` script, which starts watch mode in a terminal
const checks = [
    { args: ['run', 'tsc'], name: 'Typecheck' },
    { args: ['run', 'lint'], name: 'Lint' },
    { args: ['run', 'format:check'], name: 'Format' },
    { args: ['x', 'vitest', 'run'], name: 'Test' },
];

function formatDuration(ms) {
    return `${(ms / 1000).toFixed(1)}s`;
}

function runCheck({ args }) {
    return new Promise((resolve, reject) => {
        const child = spawn('bun', args, { stdio: 'inherit' });

        child.on('error', reject);
        child.on('exit', (code, signal) => {
            resolve(signal == null ? (code ?? 1) : 1);
        });
    });
}

const results = [];

for (const check of checks) {
    process.stdout.write(`\n[check] ${check.name}: bun ${check.args.join(' ')}\n`);

    const start = performance.now();
    const exitCode = await runCheck(check);

    results.push({
        duration: performance.now() - start,
        name: check.name,
        passed: exitCode === 0,
    });
}

process.stdout.write('\n[check] Summary\n');

for (const { duration, name, passed } of results) {
    process.stdout.write(
        `  ${passed ? 'pass' : 'FAIL'}  ${name} (${formatDuration(duration)})\n`,
    );
}

const failed = results.filter(({ passed }) => !passed);

if (failed.length > 0) {
    console.error(
        `\n${failed.length} of ${results.length} checks failed: ${failed
            .map(({ name }) => name)
            .join(', ')}`,
    );
    process.exit(1);
}

console.log(`\nAll ${results.length} checks passed.`);
