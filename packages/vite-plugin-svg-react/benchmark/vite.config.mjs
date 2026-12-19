import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const variant = process.env.SVG_PLUGIN_VARIANT;
const minified = process.env.SVG_BENCH_MINIFY === '1';

// SVGR’s bundled SVGO 3 needs this override; SVGO 4 preserves viewBox by default
const prefixIds = { name: 'prefixIds', params: { prefixClassNames: false } };
const svgo3Config = {
    plugins: [
        { name: 'preset-default', params: { overrides: { removeViewBox: false } } },
        prefixIds,
    ],
};

async function svgPlugin() {
    if (variant === 'acusti' || variant === 'acusti-optimize') {
        const { default: svgReact } = await import('@acusti/vite-plugin-svg-react');
        return variant === 'acusti' ? svgReact() : svgReact({ optimize: true });
    }
    const { default: svgr } = await import('vite-plugin-svgr');
    switch (variant) {
        case 'svgr':
            return svgr({ svgrOptions: { jsxRuntime: 'automatic' } });
        case 'svgr-optimize':
            return svgr({
                svgrOptions: {
                    jsxRuntime: 'automatic',
                    plugins: ['@svgr/plugin-svgo', '@svgr/plugin-jsx'],
                    svgoConfig: svgo3Config,
                },
            });
        case 'svgr-svgo4': {
            const { optimize } = await import('svgo');
            return svgr({
                svgrOptions: {
                    jsxRuntime: 'automatic',
                    plugins: [
                        (source, _config, state) =>
                            optimize(source, {
                                path: state.filePath,
                                plugins: ['preset-default', prefixIds],
                            }).data,
                        '@svgr/plugin-jsx',
                    ],
                },
            });
        }
        default:
            throw new Error(`Unknown SVG_PLUGIN_VARIANT: ${variant}`);
    }
}

export default defineConfig({
    build: {
        lib: {
            entry: './entry.tsx',
            fileName: () => 'bundle.js',
            formats: ['es'],
        },
        minify: minified ? 'oxc' : false,
        outDir: `dist-${variant}${minified ? '-minified' : ''}`,
        rolldownOptions: {
            external: ['react', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
        },
    },
    logLevel: 'warn',
    plugins: [await svgPlugin(), react()],
});
