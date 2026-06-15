/**
 * E2E tests for BiliMark panel injection and UI states.
 *
 * Tests 10.2–10.7 fulfill a synthetic Bilibili-like document on the real
 * bilibili.com origin, so the extension content script still runs without
 * requiring a live Bilibili session.
 *
 * Tests 10.8–10.16 exercise the full AI generation pipeline and still require:
 *   - A real Bilibili account (subtitle API)
 *   - A logged-in Gemini tab
 * These remain manual live-session checks.
 */
import type { BrowserContext, TestInfo } from '@playwright/test';
import { test, expect } from './fixtures/extension';

const SYNTHETIC_VIDEO_HTML = `
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <title>BiliMark Synthetic Video</title>
  </head>
  <body class="mac">
    <div id="app" class="app-v1">
      <div id="mirror-vdcon" class="video-container-v1">
        <div class="right-container">
          <div class="right-container-inner">
            <div class="existing-block">existing block</div>
            <div id="danmukuBox" class="danmaku-box">danmaku list</div>
          </div>
        </div>
      </div>
      <video controls></video>
    </div>
  </body>
</html>
`;

const SYNTHETIC_HOME_HTML = `
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <title>BiliMark Synthetic Home</title>
  </head>
  <body>
    <main>
      <h1>home</h1>
    </main>
  </body>
</html>
`;

// 稍后再看页是非 jinkela 的另一套页面：用普通容器 + #danmukuBox，无 .right-container/jinkela，
// 以此验证 inline 嵌入模式（面板插在弹幕盒前、随正常流排布）。
const SYNTHETIC_WATCHLATER_HTML = `
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <title>BiliMark Synthetic Watchlater</title>
  </head>
  <body>
    <div id="app">
      <div class="watchlater-player-container">
        <div class="info-block">video info</div>
        <div id="danmukuBox" class="danmaku-box">danmaku list</div>
      </div>
      <video controls></video>
    </div>
  </body>
</html>
`;

function bilibiliVideoUrl(bvid = 'BV1xx411c7mD') {
    return `https://www.bilibili.com/video/${bvid}/`;
}

function bilibiliWatchlaterUrl(bvid = 'BV1xx411c7mD') {
    return `https://www.bilibili.com/list/watchlater?bvid=${bvid}`;
}

async function routeSyntheticBilibili(context: BrowserContext) {
    await context.route('https://www.bilibili.com/**', async (route) => {
        const url = route.request().url();
        if (url.includes('/list/watchlater')) {
            await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: SYNTHETIC_WATCHLATER_HTML });
            return;
        }
        if (url.includes('/video/')) {
            await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: SYNTHETIC_VIDEO_HTML });
            return;
        }

        await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: SYNTHETIC_HOME_HTML });
    });

    await context.route('https://api.bilibili.com/**', async (route) => {
        const url = route.request().url();
        if (url.includes('/x/web-interface/view?')) {
            await route.fulfill({
                status: 200,
                contentType: 'application/json; charset=utf-8',
                body: JSON.stringify({
                    code: 0,
                    data: {
                        bvid: 'BV1xx411c7mD',
                        cid: 1001,
                        owner: { mid: 42 },
                        pages: [{ cid: 1001, page: 1, part: 'P1' }]
                    }
                })
            });
            return;
        }

        await route.fulfill({
            status: 200,
            contentType: 'application/json; charset=utf-8',
            body: JSON.stringify({ code: -1, data: null })
        });
    });
}

async function saveShot(page: import('@playwright/test').Page, testInfo: TestInfo, name: string) {
    await page.screenshot({ path: testInfo.outputPath(name), fullPage: true });
}

test.describe('Panel injection (synthetic page)', () => {
    test.beforeEach(async ({ context }) => {
        await routeSyntheticBilibili(context);
    });

    test('10.2 panel injected as floating overlay on body, outside jinkela-managed right column', async ({ context }, testInfo) => {
        const page = await context.newPage();
        await page.goto(bilibiliVideoUrl(), { waitUntil: 'domcontentloaded' });
        await expect(page.locator('#bilimark-panel')).toBeVisible({ timeout: 5000 });
        await expect.poll(async () => page.evaluate(() => {
            const panel = document.getElementById('bilimark-panel');
            // 悬浮方案：面板必须直接挂在 body 上、position:fixed，且绝不落在右栏
            // (.right-container / .right-container-inner) 子树内——那是 jinkela 的
            // reconcile 范围，任何外来节点都会触发整页崩溃 / 面板被删。
            const rightContainer = document.querySelector('.right-container');
            const insideRightColumn = !!rightContainer && !!panel && rightContainer.contains(panel);
            const pos = panel ? getComputedStyle(panel).position : '';
            return panel?.parentElement === document.body && pos === 'fixed' && !insideRightColumn;
        })).toBe(true);
        await saveShot(page, testInfo, '10.2-injected.png');
    });

    test('10.3 panel defaults to collapsed state; title and ▸ visible only', async ({ context }, testInfo) => {
        const page = await context.newPage();
        await page.goto(bilibiliVideoUrl(), { waitUntil: 'domcontentloaded' });
        await expect(page.locator('#bilimark-panel')).toBeVisible({ timeout: 5000 });
        const panel = page.locator('#bilimark-panel');
        await expect(panel.locator('.bm-header')).toHaveAttribute('data-expanded', 'false');
        await expect(panel.locator('.bm-title-row')).toContainText('BiliMark');
        await expect(panel.locator('.bm-toggle')).toHaveCount(1);
        await expect(panel.locator('.bm-regen')).toHaveCount(0);
        await expect(panel.locator('.bm-body')).toHaveCount(0);
        await saveShot(page, testInfo, '10.3-collapsed.png');
    });

    test('10.4 click title expands panel; arrow changes to ▾', async ({ context }, testInfo) => {
        const page = await context.newPage();
        await page.goto(bilibiliVideoUrl(), { waitUntil: 'domcontentloaded' });
        await expect(page.locator('#bilimark-panel')).toBeVisible({ timeout: 5000 });
        await page.locator('#bilimark-panel .bm-header').click();
        await expect(page.locator('#bilimark-panel .bm-header')).toHaveAttribute('data-expanded', 'true');
        await expect(page.locator('#bilimark-panel .bm-regen')).toHaveCount(0);
        await expect(page.locator('.bm-notice')).toContainText('暂无字幕');
        await saveShot(page, testInfo, '10.4-expanded.png');
    });

    test('10.5 click title again collapses panel; arrow changes to ▸', async ({ context }, testInfo) => {
        const page = await context.newPage();
        await page.goto(bilibiliVideoUrl(), { waitUntil: 'domcontentloaded' });
        await expect(page.locator('#bilimark-panel')).toBeVisible({ timeout: 5000 });
        await page.locator('#bilimark-panel .bm-header').click();
        await page.locator('#bilimark-panel .bm-header').click();
        await expect(page.locator('#bilimark-panel .bm-header')).toHaveAttribute('data-expanded', 'false');
        // 收起后 body 不再销毁，仅隐藏（保留内容供再展开复用）。
        await expect(page.locator('.bm-body')).toBeHidden();
        await saveShot(page, testInfo, '10.5-collapsed-again.png');
    });

    test('10.5b re-expand after collapse restores previous body (no empty panel)', async ({ context }, testInfo) => {
        const page = await context.newPage();
        await page.goto(bilibiliVideoUrl(), { waitUntil: 'domcontentloaded' });
        await expect(page.locator('#bilimark-panel')).toBeVisible({ timeout: 5000 });
        const header = page.locator('#bilimark-panel .bm-header');
        // 首次展开：合成页无字幕，渲染「暂无字幕」body。
        await header.click();
        await expect(page.locator('.bm-notice')).toContainText('暂无字幕');
        // 收起。
        await header.click();
        await expect(page.locator('#bilimark-panel .bm-header')).toHaveAttribute('data-expanded', 'false');
        // 再次展开：应复用此前渲染的内容，而不是空面板（回归用例：收起再展开看不到原有节点）。
        await header.click();
        await expect(page.locator('#bilimark-panel .bm-header')).toHaveAttribute('data-expanded', 'true');
        await expect(page.locator('.bm-notice')).toBeVisible();
        await expect(page.locator('.bm-notice')).toContainText('暂无字幕');
        await saveShot(page, testInfo, '10.5b-reexpand-restores-body.png');
    });

    test('10.6 no panel injected on non-playback Bilibili pages', async ({ context }, testInfo) => {
        const page = await context.newPage();
        await page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(1500);
        await expect(page.locator('#bilimark-panel')).toHaveCount(0);
        await saveShot(page, testInfo, '10.6-non-playback.png');
    });

    test('10.7 SPA navigation resets panel to collapsed state for new video', async ({ context }, testInfo) => {
        const page = await context.newPage();
        await page.goto(bilibiliVideoUrl('BV1xx411c7mD'), { waitUntil: 'domcontentloaded' });
        await expect(page.locator('#bilimark-panel')).toBeVisible({ timeout: 5000 });
        await page.locator('#bilimark-panel .bm-header').click();
        await expect(page.locator('#bilimark-panel .bm-header')).toHaveAttribute('data-expanded', 'true');
        await page.evaluate((url) => { history.pushState({}, '', url); }, '/video/BV1yy4y1Y7BC/');
        await expect(page.locator('#bilimark-panel .bm-header')).toHaveAttribute('data-expanded', 'false', { timeout: 5000 });
        await expect(page.locator('.bm-body')).toHaveCount(0);
        await saveShot(page, testInfo, '10.7-spa-reset.png');
    });

    test('10.7b watchlater page uses inline embed (in-flow before danmaku box, not overlay)', async ({ context }, testInfo) => {
        const page = await context.newPage();
        await page.goto(bilibiliWatchlaterUrl(), { waitUntil: 'domcontentloaded' });
        await expect(page.locator('#bilimark-panel')).toBeVisible({ timeout: 5000 });
        await expect.poll(async () => page.evaluate(() => {
            const panel = document.getElementById('bilimark-panel');
            const box = document.getElementById('danmukuBox');
            // 嵌入模式：面板是弹幕盒的前一个兄弟、同属一个父节点、position:relative，
            // 且不挂在 body 上（区别于视频页的悬浮模式）。
            const pos = panel ? getComputedStyle(panel).position : '';
            return !!panel && !!box
                && panel.nextElementSibling === box
                && panel.parentElement === box.parentElement
                && panel.parentElement !== document.body
                && pos === 'relative';
        })).toBe(true);
        await saveShot(page, testInfo, '10.7b-watchlater-inline.png');
    });
});

test.describe('Full AI pipeline (live session required)', () => {
    test.skip(true, 'Requires live bilibili.com + gemini.google.com session');

    test('10.8 video with subtitle — expanding panel triggers loading state', async ({ context }) => {
        const page = await context.newPage();
        await page.goto(bilibiliVideoUrl(), { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(2000);
        await page.locator('#bilimark-panel .bm-header').click();
        await expect(page.locator('.bm-body')).toContainText('正在通过 AI 整理字幕');
        await expect(page.locator('.bm-cue-row')).not.toHaveCount(0);
    });

    test('10.9 video without subtitle — expanding panel shows no-subtitle message', async ({ context }) => {
        const page = await context.newPage();
        await page.goto('https://www.bilibili.com/video/BV1GJ411x7h7/', { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(2000);
        await page.locator('#bilimark-panel .bm-header').click();
        await expect(page.locator('.bm-notice')).toContainText('暂无字幕');
    });

    test('10.10 click raw subtitle cue during loading — video seeks', async ({ context }) => {
        const page = await context.newPage();
        await page.goto(bilibiliVideoUrl(), { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(2000);
        await page.locator('#bilimark-panel .bm-header').click();
        await page.waitForTimeout(500);
        const firstCue = page.locator('.bm-cue-row').first();
        const ts = await firstCue.locator('span').first().innerText();
        await firstCue.click();
        const seekMs = parseTimestamp(ts);
        const currentTime = await page.evaluate(() => document.querySelector<HTMLVideoElement>('video')?.currentTime ?? -1);
        expect(Math.abs(currentTime - seekMs / 1000)).toBeLessThan(1);
    });

    test('10.11 outline tree renders after generation — chapter nodes collapsed by default', async ({ context }) => {
        const page = await context.newPage();
        await page.goto(bilibiliVideoUrl(), { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(2000);
        await page.locator('#bilimark-panel .bm-header').click();
        await expect(page.locator('.bm-chapter')).not.toHaveCount(0, { timeout: 120_000 });
    });

    test('10.12 click chapter node text — video seeks to chapter startMs', async ({ context }) => {
        const page = await context.newPage();
        await page.goto(bilibiliVideoUrl(), { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(2000);
        await page.locator('#bilimark-panel .bm-header').click();
        await expect(page.locator('.bm-chapter')).not.toHaveCount(0, { timeout: 120_000 });
        const ts = await page.locator('.bm-chapter').first().locator('span[style*="00aeec"]').innerText();
        await page.locator('.bm-chapter').first().locator('span[style*="font-weight"]').click();
        const seekMs = parseTimestamp(ts);
        const currentTime = await page.evaluate(() => document.querySelector<HTMLVideoElement>('video')?.currentTime ?? -1);
        expect(Math.abs(currentTime - seekMs / 1000)).toBeLessThan(1);
    });

    test('10.13 click paragraph node text — video seeks to paragraph startMs', async ({ context }) => {
        const page = await context.newPage();
        await page.goto(bilibiliVideoUrl(), { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(2000);
        await page.locator('#bilimark-panel .bm-header').click();
        await expect(page.locator('.bm-paragraph')).not.toHaveCount(0, { timeout: 120_000 });
        const ts = await page.locator('.bm-paragraph').first().locator('span[style*="00aeec"]').innerText();
        await page.locator('.bm-paragraph').first().click();
        const seekMs = parseTimestamp(ts);
        const currentTime = await page.evaluate(() => document.querySelector<HTMLVideoElement>('video')?.currentTime ?? -1);
        expect(Math.abs(currentTime - seekMs / 1000)).toBeLessThan(1);
    });

    test('10.14 click chapter arrow — collapses/expands children; no seek', async ({ context }) => {
        const page = await context.newPage();
        await page.goto(bilibiliVideoUrl(), { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(2000);
        await page.locator('#bilimark-panel .bm-header').click();
        await expect(page.locator('.bm-chapter')).not.toHaveCount(0, { timeout: 120_000 });
        const before = await page.evaluate(() => document.querySelector<HTMLVideoElement>('video')?.currentTime ?? 0);
        const arrow = page.locator('.bm-chapter').first().locator('.bm-node-arrow');
        await arrow.click();
        await expect(page.locator('.bm-chapter').first().locator('.bm-paragraph-list')).toBeHidden();
        const after = await page.evaluate(() => document.querySelector<HTMLVideoElement>('video')?.currentTime ?? 0);
        expect(after).toBe(before);
    });

    test('10.15 expanded panel does not show regenerate button', async ({ context }) => {
        const page = await context.newPage();
        await page.goto(bilibiliVideoUrl(), { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(2000);
        await page.locator('#bilimark-panel .bm-header').click();
        await expect(page.locator('.bm-chapter')).not.toHaveCount(0, { timeout: 120_000 });
        await expect(page.locator('.bm-regen')).toHaveCount(0);
    });

    test('10.16 error state — retry button visible on failure; click restarts', async ({ context }) => {
        const page = await context.newPage();
        await page.goto(bilibiliVideoUrl(), { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(2000);
        await page.addInitScript(() => {
            const rt = window.chrome?.runtime as Record<string, unknown> | undefined;
            if (rt?.['sendMessage']) {
                (rt as Record<string, unknown>)['sendMessage'] = (
                    _msg: unknown,
                    cb: (r: unknown) => void
                ) => cb({ type: 'ORGANIZE_ERROR', error: 'test error' });
            }
        });
        await page.locator('#bilimark-panel .bm-header').click();
        await expect(page.locator('.bm-retry')).toBeVisible({ timeout: 30_000 });
        await page.locator('.bm-retry').click();
        await expect(page.locator('.bm-body')).toContainText('正在通过 AI 整理字幕', { timeout: 5000 });
    });
});

function parseTimestamp(ts: string): number {
    const m = ts.match(/(\d+):(\d+)/);
    if (!m) return 0;
    return (parseInt(m[1], 10) * 60 + parseInt(m[2], 10)) * 1000;
}
