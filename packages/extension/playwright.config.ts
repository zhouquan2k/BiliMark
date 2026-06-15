import { defineConfig } from '@playwright/test';

export default defineConfig({
    testDir: './tests',
    timeout: 30_000,
    use: {
        channel: 'chromium',
    },
    projects: [
        {
            name: 'chromium-extension',
            use: {
                channel: 'chromium',
                // Extension dist path — set in fixture via launchOptions
            },
        },
    ],
    webServer: undefined,
});
