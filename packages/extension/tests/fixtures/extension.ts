import { test as base, chromium, type BrowserContext } from '@playwright/test';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const EXTENSION_PATH = resolve(__dirname, '../../dist');

export const test = base.extend<{
    context: BrowserContext;
    extensionId: string;
}>({
    // Override the default context to load the unpacked extension
    context: async ({}, use) => {
        const context = await chromium.launchPersistentContext('', {
            channel: 'chromium',
            args: [
                `--disable-extensions-except=${EXTENSION_PATH}`,
                `--load-extension=${EXTENSION_PATH}`,
            ],
            headless: false,
        });
        await use(context);
        await context.close();
    },

    extensionId: async ({ context }, use) => {
        // Wait for the extension service worker to register
        let [background] = context.serviceWorkers();
        if (!background) {
            background = await context.waitForEvent('serviceworker');
        }
        const extensionId = background.url().split('/')[2];
        await use(extensionId);
    },
});

export { expect } from '@playwright/test';
