import { defineConfig } from '../../vite.config.base.js';

export default defineConfig({
    build: {
        rolldownOptions: {
            external: [/^@acusti\//],
            // one file per module, so an app can put them in different chunks:
            // the site loads isActionSpec with every Playground, and
            // serialize only once there’s a share link
            output: { preserveModules: true, preserveModulesRoot: 'src' },
        },
    },
});
