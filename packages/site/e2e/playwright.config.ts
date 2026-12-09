import { defineConfig, devices } from '@playwright/test';

// these run against the site as last built (`bun run build`, then the
// site’s `build`), served as Netlify serves it by scripts/preview.mjs

const PORT = 4393;

export default defineConfig({
    forbidOnly: Boolean(process.env.CI),
    fullyParallel: true,
    projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
    reporter: process.env.CI ? 'github' : 'list',
    testDir: '.',
    testMatch: '*.e2e.ts',
    use: {
        baseURL: `http://localhost:${PORT}`,
        // CI doesn’t upload test-results, so a trace there is never opened
        trace: process.env.CI ? 'off' : 'retain-on-failure',
    },
    webServer: {
        command: 'node scripts/preview.mjs',
        cwd: '..',
        env: { PORT: String(PORT) },
        port: PORT,
        timeout: 30_000,
    },
});
