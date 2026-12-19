// Usage: node analyze-full-app.mjs results/full-app-floor
//
// Reads results.json and samples.json from the directory and writes
// analysis.json beside them. Every comparison is round-paired: a build
// against another variant’s build in the same round, seconds apart.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const directory = path.resolve(process.argv[2] ?? '.');
const report = JSON.parse(readFileSync(path.join(directory, 'results.json'), 'utf8'));
const { builds } = JSON.parse(readFileSync(path.join(directory, 'samples.json'), 'utf8'));
const measured = builds.filter((build) => !build.warmup);
const rounds = [...new Set(measured.map((build) => build.round))].sort((a, b) => a - b);
const metrics = ['milliseconds', 'clientMilliseconds', 'ssrMilliseconds'];
const plugin = 'acusti-070';
const bootstrapMethod =
    '10000 resamples of round-paired values; percentile interval for median; fixed LCG seed; descriptive, not a controlled-host guarantee';

function median(values) {
    const sorted = values.toSorted((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function sample(variant, metric, keptRounds = rounds) {
    return keptRounds.map((round) => {
        const build = measured.find(
            (candidate) => candidate.round === round && candidate.variant === variant,
        );
        assert.ok(build, `no ${variant} build in round ${round}`);
        return build[metric];
    });
}

// the seed restarts for every interval, so each is reproducible on its own
function interval(values) {
    let seed = 20261201;
    const randomIndex = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return Math.floor((seed / 2 ** 32) * values.length);
    };
    const medians = Array.from({ length: 10000 }, () =>
        median(Array.from(values, () => values[randomIndex()])),
    ).sort((a, b) => a - b);
    return [medians[249], medians[9749]];
}

// how much longer `slower` took than `faster`, in milliseconds and as a share
// of `slower`’s own build in the same round
function compare(slower, faster, metric, keptRounds) {
    const slow = sample(slower, metric, keptRounds);
    const fast = sample(faster, metric, keptRounds);
    const differences = slow.map((value, index) => value - fast[index]);
    const shares = differences.map((difference, index) => difference / slow[index]);
    return {
        medianMilliseconds: median(differences),
        interval95Milliseconds: interval(differences),
        medianShare: median(shares),
        interval95Share: interval(shares),
        roundsSlower: differences.filter((difference) => difference > 0).length,
        rounds: differences.length,
        differencesMilliseconds: differences,
    };
}

function comparisons(keptRounds) {
    const pairs = report.methodology.variants
        .filter((variant) => variant !== plugin)
        // the stub does no SVG work, so each pipeline is measured above it
        .map((variant) => (variant === 'stub' ? [plugin, 'stub'] : [variant, plugin]));
    if (report.methodology.variants.includes('stub')) pairs.push(['svgr', 'stub']);
    return Object.fromEntries(
        pairs.map(([slower, faster]) => [
            `${slower} above ${faster}`,
            Object.fromEntries(
                metrics.map((metric) => [
                    metric,
                    compare(slower, faster, metric, keptRounds),
                ]),
            ),
        ]),
    );
}

// Tukey’s rule on each variant’s wall times: a build is an outlier above the
// upper quartile plus 1.5 times the interquartile range
function roundsWithoutOutliers() {
    const quantile = (sorted, q) => {
        const position = (sorted.length - 1) * q;
        const below = Math.floor(position);
        const above = Math.min(below + 1, sorted.length - 1);
        return sorted[below] + (sorted[above] - sorted[below]) * (position - below);
    };
    const flagged = new Set();
    for (const variant of report.methodology.variants) {
        const times = sample(variant, 'milliseconds');
        const sorted = times.toSorted((a, b) => a - b);
        const upper = quantile(sorted, 0.75);
        const fence = upper + 1.5 * (upper - quantile(sorted, 0.25));
        times.forEach((time, index) => {
            if (time > fence) flagged.add(rounds[index]);
        });
    }
    return rounds.filter((round) => !flagged.has(round));
}

const analysis = { bootstrapMethod, comparisons: comparisons(rounds) };
if (report.methodology.variants.includes('stub')) {
    // of the time svgr’s SVG step adds to a round’s build, the share this
    // plugin doesn’t add; above 1 where noise put the plugin under the stub
    const [svgr, own, stub] = ['svgr', plugin, 'stub'].map((variant) =>
        sample(variant, 'milliseconds'),
    );
    const shares = svgr.map(
        (value, index) => (value - own[index]) / (value - stub[index]),
    );
    analysis.shareOfSVGRCostRemoved = {
        median: median(shares),
        interval95: interval(shares),
        shares,
    };
}
const keptRounds = roundsWithoutOutliers();
analysis.withoutOutlierRounds = {
    rule: 'drops every round in which any variant’s wall time is above its upper quartile plus 1.5 times its interquartile range (linear-interpolated quartiles); a robustness check, not the reported result',
    roundsKept: keptRounds.length,
    roundsDropped: rounds.filter((round) => !keptRounds.includes(round)),
    comparisons: comparisons(keptRounds),
};
writeFileSync(
    path.join(directory, 'analysis.json'),
    JSON.stringify(analysis, null, 4) + '\n',
);
const format = (value) => `${Math.round(value)}ms`;
for (const [name, byMetric] of Object.entries(analysis.comparisons)) {
    const {
        interval95Milliseconds,
        medianMilliseconds,
        rounds: total,
        roundsSlower,
    } = byMetric.milliseconds;
    console.log(
        `${name}: ${format(medianMilliseconds)} (${interval95Milliseconds.map(format).join(' to ')}), ${roundsSlower}/${total} rounds`,
    );
}
