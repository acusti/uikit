import styleSheets from '@acusti/sheets/vite';
import { defineConfig } from 'vite';

// `vite build` makes the default build, `vite build --mode raw` the raw one
export default defineConfig(({ mode }) => ({
    build: {
        lib: { entry: 'src/index.ts', formats: ['es'] },
        outDir: mode === 'raw' ? 'dist/raw' : 'dist/default',
        rolldownOptions: {
            external: [/^react(-dom)?(\/|$)/],
            // a file for each module, as a library uses so that an app’s
            // bundler drops what it doesn’t import, which puts `Later` in a
            // chunk below the output’s root
            output: {
                entryFileNames: '[name].js',
                preserveModules: true,
                preserveModulesRoot: 'src',
            },
        },
    },
    oxc: { jsx: { runtime: 'automatic' } },
    plugins: [
        styleSheets({
            library: mode === 'raw' ? 'raw' : 'default',
            prefix: '@fixture/ui/',
        }),
    ],
}));
