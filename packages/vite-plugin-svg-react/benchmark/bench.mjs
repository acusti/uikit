import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { performance } from 'node:perf_hooks';
import { gzipSync } from 'node:zlib';

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const variants = ['acusti', 'svgr', 'acusti-optimize', 'svgr-optimize', 'svgr-svgo4'];
const warmups = 7;
const iterations = 20;
const corpus = JSON.parse(readFileSync('corpus.json', 'utf8'));
const samples = Object.fromEntries(variants.map((variant) => [variant, []]));
const outputHashes = Object.fromEntries(variants.map((variant) => [variant, new Set()]));
const builds = [];
const startedAt = new Date().toISOString();

function stats(values) {
    const sorted = values.toSorted((a, b) => a - b);
    const mean = values.reduce((sum, n) => sum + n, 0) / values.length;
    return {
        min: sorted[0],
        median: (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2,
        mean,
        max: sorted.at(-1),
        stddev: Math.sqrt(
            values.reduce((sum, n) => sum + (n - mean) ** 2, 0) / values.length,
        ),
    };
}

for (let round = 0; round < warmups + iterations; round++) {
    // Rotate the first variant so each occupies every order position equally in measured rounds
    const order = variants.map((_, index) => variants[(round + index) % variants.length]);
    for (const variant of order) {
        const start = performance.now();
        const stdout = execFileSync(
            process.execPath,
            ['node_modules/vite/bin/vite.js', 'build'],
            {
                // an inherited SVG_BENCH_MINIFY would send the build to another directory
                env: {
                    ...process.env,
                    SVG_BENCH_MINIFY: '',
                    SVG_PLUGIN_VARIANT: variant,
                },
                encoding: 'utf8',
                stdio: ['ignore', 'pipe', 'pipe'],
            },
        );
        const milliseconds = performance.now() - start;
        const bytes = readFileSync(`dist-${variant}/bundle.js`);
        const hash = createHash('sha256').update(bytes).digest('hex');
        outputHashes[variant].add(hash);
        builds.push({
            round,
            variant,
            warmup: round < warmups,
            milliseconds,
            hash,
            stdout,
        });
        if (round >= warmups) samples[variant].push(milliseconds);
        writeFileSync(
            'samples.json',
            JSON.stringify({ startedAt, builds }, null, 2) + '\n',
        );
    }
    console.log(
        `${round < warmups ? 'warmup' : 'measured'} round ${round < warmups ? round + 1 : round - warmups + 1}/${round < warmups ? warmups : iterations}`,
    );
}

const results = {};
for (const variant of variants) {
    assert.equal(
        outputHashes[variant].size,
        1,
        `${variant} output changed between builds`,
    );
    const bytes = readFileSync(`dist-${variant}/bundle.js`);
    const components = Object.values(await import(`./dist-${variant}/bundle.js`));
    assert.equal(
        components.length,
        corpus.files.length,
        `${variant} lost an icon export`,
    );
    const rendered = components.map((Component) =>
        renderToStaticMarkup(createElement(Component)),
    );
    assert.ok(
        rendered.every((html) => html.startsWith('<svg')),
        `${variant} emitted a non-SVG root`,
    );
    writeFileSync(`rendered-${variant}.json`, JSON.stringify(rendered, null, 2) + '\n');
    // Separate, untimed builds distinguish formatting overhead from shipped-code size
    execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build'], {
        env: { ...process.env, SVG_PLUGIN_VARIANT: variant, SVG_BENCH_MINIFY: '1' },
        stdio: ['ignore', 'pipe', 'pipe'],
    });
    const minified = readFileSync(`dist-${variant}-minified/bundle.js`);
    results[variant] = {
        milliseconds: stats(samples[variant]),
        bundleBytes: bytes.length,
        gzipBytes: gzipSync(bytes, { level: 9 }).length,
        minifiedBytes: minified.length,
        minifiedGzipBytes: gzipSync(minified, { level: 9 }).length,
        outputSHA256: [...outputHashes[variant]][0],
        exports: components.length,
        viewBoxes: rendered.filter((html) => /\bviewBox=/.test(html)).length,
    };
}

const versions = {};
for (const name of Object.keys(
    JSON.parse(readFileSync('package.json', 'utf8')).dependencies,
)) {
    versions[name] = JSON.parse(
        readFileSync(`node_modules/${name}/package.json`, 'utf8'),
    ).version;
}
versions['@svgr/plugin-svgo/svgo'] = execFileSync(
    process.execPath,
    [
        '--input-type=module',
        '-e',
        'import {createRequire} from "node:module"; const r=createRequire(import.meta.resolve("@svgr/plugin-svgo")); console.log(r("svgo/package.json").version)',
    ],
    { encoding: 'utf8' },
).trim();
const report = {
    startedAt,
    finishedAt: new Date().toISOString(),
    environment: {
        platform: process.platform,
        arch: process.arch,
        release: os.release(),
        cpu: os.cpus()[0].model,
        memoryBytes: os.totalmem(),
        node: process.version,
        bun: execFileSync('bun', ['--version'], { encoding: 'utf8' }).trim(),
        loadAverageAfter: os.loadavg(),
    },
    versions,
    methodology: {
        warmups,
        iterations,
        variants,
        minify: false,
        order: 'rotating, sequential, fresh Node process per vite build',
        timer: 'CLI wall time including process startup and config loading',
    },
    corpus,
    results,
};
writeFileSync('results.json', JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
