import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const variant = process.env.SVG_PLUGIN_VARIANT;
const appRequire = createRequire(process.env.SVG_BENCH_APP_CONFIG);
const benchmarkRequire = createRequire(import.meta.url);
if (variant === 'svgr' || variant === 'acusti-062') {
    const comparator = variant === 'svgr' ? 'vite-plugin-svgr' : 'svg-react-062';
    const comparatorRequire = createRequire(benchmarkRequire.resolve(comparator));
    assert.equal(
        comparatorRequire.resolve('vite'),
        appRequire.resolve('vite'),
        'Comparator must share the app’s Vite instance',
    );
}
const { default: appConfig } = await import(
    pathToFileURL(process.env.SVG_BENCH_APP_CONFIG).href
);

export default async function config(environment) {
    const resolved = await appConfig(environment);
    const plugins = (await Promise.all(resolved.plugins)).flat(Infinity).filter(Boolean);
    let replacements = 0;
    for (let index = 0; index < plugins.length; index++) {
        if (plugins[index].name !== 'vite-plugin-svg-react') continue;
        replacements++;
        switch (variant) {
            case 'acusti-070':
                // keep the app’s actual installed plugin and its actual configuration
                break;
            case 'acusti-062': {
                const { default: svgReact } = await import('svg-react-062');
                plugins[index] = svgReact({ optimize: true });
                break;
            }
            case 'stub': {
                // the floor for SVG work: every .svg?react import becomes an
                // empty component without reading the file, through the same
                // kind of filtered load hook
                plugins[index] = {
                    enforce: 'pre',
                    load: {
                        filter: { id: /\.svg\?react$/ },
                        handler: () => 'export default function SVG() { return null; }',
                    },
                    name: 'svg-stub',
                };
                break;
            }
            case 'svgr': {
                const { default: svgr } = await import('vite-plugin-svgr');
                const { default: svgo } = await import('@svgr/plugin-svgo');
                const { default: jsx } = await import('@svgr/plugin-jsx');
                plugins[index] = svgr({
                    svgrOptions: {
                        jsxRuntime: 'automatic',
                        plugins: [svgo, jsx],
                        svgoConfig: {
                            plugins: [
                                {
                                    name: 'preset-default',
                                    params: { overrides: { removeViewBox: false } },
                                },
                                {
                                    name: 'prefixIds',
                                    params: { prefixClassNames: false },
                                },
                            ],
                        },
                    },
                });
                break;
            }
            default:
                throw new Error(`Unknown SVG_PLUGIN_VARIANT: ${variant}`);
        }
    }
    assert.equal(
        replacements,
        1,
        'Expected exactly one SVG plugin in the real app config',
    );
    console.log(`[svg-benchmark] variant=${variant}; SVG plugin matches=${replacements}`);
    return {
        ...resolved,
        root: path.dirname(process.env.SVG_BENCH_APP_CONFIG),
        plugins,
    };
}
