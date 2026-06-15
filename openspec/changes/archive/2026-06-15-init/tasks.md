## 1. Project Scaffold

- [x] 1.1 Initialize pnpm monorepo with `pnpm-workspace.yaml` and root `package.json`
- [x] 1.2 Create `packages/extension/` package with `manifest.json` (MV3), `package.json`, and `tsconfig.json`
- [x] 1.3 Configure build tooling (Vite or esbuild) for content scripts, background SW, and Gemini content script
- [x] 1.4 Add Playwright dev dependency and configure `playwright.config.ts` with `channel: 'chromium'` for MV3 extension testing
- [x] 1.5 Create `ARCHITECTURE.md` as the baseline architecture document based on `openspec/changes/init/design.md`

## 2. Domain Types

- [x] 2.1 Define `SubtitleCue { startMs: number; text: string }` and `SubtitleTrack` types
- [x] 2.2 Define `OutlineNode { title: string; text: string; startMs: number; children: OutlineNode[] }` and `Outline` types
- [x] 2.3 Define `AiSiteAdapter` interface with `fillPrompt / submit / awaitResponse / extractText` methods

## 3. Bilibili Content Script — Page Detection & Panel Injection

- [x] 3.1 Implement `VideoPageDetector`: detect Bilibili playback page URLs (`/video/*`, `/list/watchlater*`), parse `bvid`/`cid`, observe `history.pushState`/`popstate` for SPA navigation
- [x] 3.2 Implement `PanelController`: create and inject the BiliMark panel DOM above the danmaku list; manage state machine (collapsed / loading / outline / noSubtitle / error)
- [x] 3.3 Implement collapsed-state UI: title "BiliMark" + ▸ arrow; expand/collapse toggle on title click
- [x] 3.4 Implement loading-state UI: loading indicator with "正在通过 AI 整理字幕…" + raw subtitle list placeholder
- [x] 3.5 Implement no-subtitle-state UI: display "暂无字幕，BiliMark 不可用"
- [x] 3.6 Implement error-state UI: error message + "重试" button that restarts generation
- [x] 3.7 Add "重新生成 ↻" button to expanded panel header; wire to restart pipeline

## 4. Bilibili Content Script — Subtitle Fetch

- [x] 4.1 Implement `SubtitleService.fetchTrack(bvid, cid)`: call Bilibili subtitle API, prefer AI subtitle over manual subtitle
- [x] 4.2 Parse API response into `SubtitleTrack` with `SubtitleCue[]` items (startMs, text)
- [x] 4.3 Handle no-subtitle case: return null / emit noSubtitle event to PanelController

## 5. Bilibili Content Script — Views & Player Control

- [x] 5.1 Implement `SubtitleListView`: render raw subtitle cues as flat scrollable list with `[mm:ss]` timestamps; emit cue-click event with `startMs`
- [x] 5.2 Implement `OutlineTreeView`: render three-level collapsible tree; chapter nodes default collapsed; emit node-click event with `startMs`; arrow click toggles collapse only (no seek)
- [x] 5.3 Implement `PlayerController.seekTo(ms)`: set `<video>.currentTime = ms / 1000` on the Bilibili video element

## 6. Bilibili Content Script — Outline Generation

- [x] 6.1 Implement `OutlineGenerator.buildPrompt(track)`: format subtitle cues as `[mm:ss] <text>` lines with instructions for Gemini to return chapters/paragraphs with `[mm:ss]` prefixes
- [x] 6.2 Implement `OutlineGenerator.parseResponse(text)`: parse `[mm:ss]`-prefixed chapter/paragraph structure from Gemini response into `Outline`; fallback to nearest-cue heuristic if timestamp missing
- [x] 6.3 Implement `OutlineGenerator.generate(track)`: send ORGANIZE message to background SW and await `Outline` response

## 7. Background Service Worker

- [x] 7.1 Implement `AiTabManager.getOrCreateTab()`: find existing Gemini tab by URL (`gemini.google.com`) or create a new one with `active: false`
- [x] 7.2 Implement `AiTabManager.waitUntilReady(tabId)`: await ready-signal message from Gemini content script before resolving
- [x] 7.3 Implement `OrganizeOrchestrator`: handle ORGANIZE message from Bilibili CS, invoke AiTabManager, forward prompt to Gemini CS, relay response back to Bilibili CS
- [x] 7.4 Auto-close Gemini tabs opened by the extension after each generation run; keep reused user tabs open

## 8. Gemini Content Script

- [x] 8.1 Integrate JARVIS Gemini DOM model provider as the underlying automation layer
- [x] 8.2 Implement `GeminiAdapter` as thin wrapper: implement `AiSiteAdapter` interface by delegating to JARVIS provider
- [x] 8.3 Send ready-signal to background SW when Gemini input is available
- [x] 8.4 Handle incoming prompt message: fill, submit, await response, extract text, send back to background SW

## 9. Extension Manifest & Permissions

- [x] 9.1 Configure `manifest.json`: MV3, permissions (`tabs`, `scripting`), host permissions (`*://*.bilibili.com/*`, `*://gemini.google.com/*`)
- [x] 9.2 Register content scripts for Bilibili and Gemini origins; register background SW
- [x] 9.3 Verify extension loads unpacked in Chrome without errors

## 10. E2E Tests (Playwright, channel: chromium)

- [x] 10.1 Setup Playwright extension loading fixture (load unpacked extension from build output, `channel: 'chromium'`)
- [x] 10.2 E2E: Panel injected above danmaku list on Bilibili video playback page
- [x] 10.3 E2E: Panel defaults to collapsed state; title and ▸ arrow visible only
- [x] 10.4 E2E: Click title expands panel; arrow changes to ▾
- [x] 10.5 E2E: Click title again collapses panel; arrow changes to ▸
- [x] 10.6 E2E: No panel injected on non-playback Bilibili pages
- [x] 10.7 E2E: SPA navigation resets panel to collapsed state for new video
- [x] 10.8 E2E: Video with subtitle — expanding panel triggers loading state with raw subtitle list
- [x] 10.9 E2E: Video without subtitle — expanding panel shows no-subtitle message; no AI request made
- [x] 10.10 E2E: Click raw subtitle cue during loading — video seeks to cue's startMs
- [x] 10.11 E2E: Outline tree renders after generation — chapter nodes visible and collapsed by default
- [x] 10.12 E2E: Click chapter node text — video seeks to chapter startMs
- [x] 10.13 E2E: Click paragraph node text — video seeks to paragraph startMs
- [x] 10.14 E2E: Click chapter arrow — collapses/expands children; video does not seek
- [x] 10.15 E2E: Click "重新生成 ↻" — generation pipeline restarts; outline refreshes
- [x] 10.16 E2E: Error state — retry button visible on failure; click restarts generation

## 11. Build Verification

- [x] 11.1 Run all E2E tests: `pnpm --filter extension test` — all pass
- [x] 11.2 Run production build: `pnpm --filter extension build` — no errors
