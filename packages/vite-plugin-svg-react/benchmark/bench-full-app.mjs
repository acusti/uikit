// Usage: node bench-full-app.mjs /path/to/app [variants]
//
// Builds the whole application once per variant per round, through the
// wrapper config in vite.full-app.config.mjs. It expects Outlyne’s layout
// (packages/main, a root `build` script that passes --config through), so it
// is here as a record of the method.
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const repo = path.resolve(process.argv[2] ?? '.');
const here = path.dirname(fileURLToPath(import.meta.url));
const output = path.join(here, 'full-app');
// the second recorded run compared versions instead: acusti-070,acusti-062,svgr
const variants = (process.argv[3] ?? 'acusti-070,svgr,stub').split(',');
const warmups = 2;
const iterations = 20;
const startedAt = new Date().toISOString();
const builds = [];
mkdirSync(output, { recursive: true });

function stats(samples) {
    const sorted = samples.toSorted((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const mean = samples.reduce((sum, n) => sum + n, 0) / samples.length;
    return {
        min: sorted[0],
        median:
            sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid],
        mean,
        max: sorted.at(-1),
        stddev: Math.sqrt(
            samples.reduce((sum, n) => sum + (n - mean) ** 2, 0) / samples.length,
        ),
    };
}

function outputSummary(tier) {
    const directory = path.join(repo, 'packages/main/build', tier);
    const files = readdirSync(directory, { recursive: true })
        .filter((file) => file.endsWith('.js'))
        .sort();
    let bytes = 0;
    let gzipBytes = 0;
    const hash = createHash('sha256');
    for (const file of files) {
        const buffer = readFileSync(path.join(directory, file));
        bytes += buffer.length;
        gzipBytes += gzipSync(buffer, { level: 9 }).length;
        hash.update(file + '\0')
            .update(buffer)
            .update('\0');
    }
    return { files: files.length, bytes, gzipBytes, sha256: hash.digest('hex') };
}

const sourceCommit = execFileSync('git', ['rev-parse', 'HEAD'], {
    cwd: repo,
    encoding: 'utf8',
}).trim();
for (let round = 0; round < warmups + iterations; round++) {
    const order = variants.map((_, index) => variants[(round + index) % variants.length]);
    for (const variant of order) {
        const env = {
            ...process.env,
            SVG_PLUGIN_VARIANT: variant,
            SVG_BENCH_APP_CONFIG: path.join(repo, 'packages/main/vite.config.ts'),
            REACT_ROUTER_ROOT: path.join(repo, 'packages/main'),
            WRANGLER_SEND_METRICS: 'false',
            NO_COLOR: '1',
        };
        // local measurements must never upload source maps
        delete env.SENTRY_AUTH_TOKEN;
        const args = [
            'run',
            'build',
            '--config',
            path.join(here, 'vite.full-app.config.mjs'),
        ];
        const start = performance.now();
        const child = spawnSync('bun', args, {
            cwd: repo,
            env,
            encoding: 'utf8',
            maxBuffer: 32 * 1024 * 1024,
            timeout: 180_000,
        });
        const milliseconds = performance.now() - start;
        const log = (child.stdout ?? '') + (child.stderr ?? '');
        writeFileSync(
            path.join(output, `${String(round).padStart(2, '0')}-${variant}.log`),
            log,
        );
        assert.equal(
            child.status,
            0,
            `${variant} round ${round} failed: ${child.error?.message ?? child.signal}; see log`,
        );
        assert.ok(
            log.includes(`[svg-benchmark] variant=${variant}; SVG plugin matches=1`),
            'Wrapper was not used',
        );
        const buildSeconds = [...log.matchAll(/built in ([\d.]+)(ms|s)/g)].map(
            (match) => Number(match[1]) / (match[2] === 'ms' ? 1000 : 1),
        );
        const transformed = [...log.matchAll(/([\d,]+) modules transformed/g)].map(
            (match) => Number(match[1].replaceAll(',', '')),
        );
        assert.equal(buildSeconds.length, 2, 'Expected client and SSR build timings');
        assert.equal(transformed.length, 2, 'Expected client and SSR module counts');
        const sample = {
            round,
            variant,
            warmup: round < warmups,
            milliseconds,
            clientMilliseconds: buildSeconds[0] * 1000,
            ssrMilliseconds: buildSeconds[1] * 1000,
            clientModules: transformed[0],
            ssrModules: transformed[1],
            output: {
                client: outputSummary('client'),
                server: outputSummary('server'),
            },
        };
        builds.push(sample);
        writeFileSync(
            path.join(output, 'samples.json'),
            JSON.stringify(
                { sourceCommit, startedAt, warmups, iterations, variants, builds },
                null,
                2,
            ) + '\n',
        );
        console.log(
            `${sample.warmup ? 'warmup' : 'measured'} ${round < warmups ? round + 1 : round - warmups + 1}: ${variant} ${(milliseconds / 1000).toFixed(3)}s (client ${buildSeconds[0]}s; SSR ${buildSeconds[1]}s)`,
        );
    }
}

const results = {};
for (const variant of variants) {
    const samples = builds.filter((build) => build.variant === variant && !build.warmup);
    results[variant] = {
        wallMilliseconds: stats(samples.map((sample) => sample.milliseconds)),
        clientMilliseconds: stats(samples.map((sample) => sample.clientMilliseconds)),
        ssrMilliseconds: stats(samples.map((sample) => sample.ssrMilliseconds)),
        summedViteMilliseconds: stats(
            samples.map((sample) => sample.clientMilliseconds + sample.ssrMilliseconds),
        ),
        clientModuleCounts: [...new Set(samples.map((sample) => sample.clientModules))],
        ssrModuleCounts: [...new Set(samples.map((sample) => sample.ssrModules))],
        clientOutputHashes: [
            ...new Set(samples.map((sample) => sample.output.client.sha256)),
        ],
        serverOutputHashes: [
            ...new Set(samples.map((sample) => sample.output.server.sha256)),
        ],
        output: samples.at(-1).output,
    };
}
assert.equal(
    execFileSync('git', ['rev-parse', 'HEAD'], {
        cwd: repo,
        encoding: 'utf8',
    }).trim(),
    sourceCommit,
    'Source commit moved',
);
const report = {
    startedAt,
    finishedAt: new Date().toISOString(),
    sourceCommit,
    appLockfileSHA256: createHash('sha256')
        .update(readFileSync(path.join(repo, 'bun.lock')))
        .digest('hex'),
    environment: {
        cpu: os.cpus()[0].model,
        memoryBytes: os.totalmem(),
        platform: process.platform,
        arch: process.arch,
        node: process.version,
        bun: execFileSync('bun', ['--version'], { encoding: 'utf8' }).trim(),
        loadAverageAfter: os.loadavg(),
    },
    versions: Object.fromEntries(
        [
            '@acusti/vite-plugin-svg-react',
            '@oxvg/napi',
            'vite',
            'react',
            '@react-router/dev',
            '@cloudflare/vite-plugin',
            '@acusti/vite-plugin-react-compiler',
        ].map((name) => [
            name,
            JSON.parse(
                readFileSync(path.join(repo, 'node_modules', name, 'package.json')),
            ).version,
        ]),
    ),
    methodology: {
        warmups,
        iterations,
        variants,
        command:
            'bun run build --config <benchmark wrapper around the unchanged app config>',
        optimization:
            'on for every variant; SVGR uses automatic JSX runtime, preserved viewBox, and no class-name prefixing',
        caches: 'fresh process per build, warm filesystem and existing Vite caches; no cache clearing between variants',
        outputs:
            'normal app build directory, overwritten sequentially; output/gzip inspection outside timed interval',
        vitePeer:
            'Comparator packages symlink to the app’s exact Vite package; wrapper asserts identical resolved Vite entry paths',
        sentryUploads: false,
    },
    results,
};
writeFileSync(path.join(output, 'results.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
