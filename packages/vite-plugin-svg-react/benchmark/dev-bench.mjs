import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const variants = ['acusti', 'svgr', 'acusti-optimize', 'svgr-optimize'];
const WARMUP = 3;
const ROUNDS = 20;
const samples = [];

for (let round = -WARMUP; round < ROUNDS; round++) {
    for (let index = 0; index < variants.length; index++) {
        const variant = variants[(index + round + WARMUP) % variants.length];
        const out = execFileSync(process.execPath, ['dev-sample.mjs'], {
            env: { ...process.env, SVG_PLUGIN_VARIANT: variant },
        });
        if (round >= 0) samples.push({ round, variant, ...JSON.parse(out) });
    }
}

const median = (values) => {
    const sorted = values.toSorted((a, b) => a - b);
    const mid = sorted.length / 2;
    return (sorted[Math.floor(mid - 0.5)] + sorted[Math.ceil(mid - 0.5)]) / 2;
};
const summary = variants.map((variant) => {
    const own = samples.filter((sample) => sample.variant === variant);
    const transforms = own.map((sample) => sample.transforms);
    return {
        variant,
        count: own[0].count,
        startup: median(own.map((sample) => sample.startup)).toFixed(1),
        transforms: median(transforms).toFixed(1),
        min: Math.min(...transforms).toFixed(1),
        max: Math.max(...transforms).toFixed(1),
        total: median(own.map((sample) => sample.total)).toFixed(1),
    };
});
writeFileSync('dev-samples.json', JSON.stringify({ samples, summary }, null, 2));
console.table(summary);
