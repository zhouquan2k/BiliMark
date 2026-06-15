# BiliMark — Architecture

## Overview

BiliMark is an MV3 Chrome extension that injects a collapsible outline panel aligned over the top of the Bilibili danmaku list (a floating overlay on `/video/*` pages, an inline embed on the watch-later page). It fetches the video's subtitle track, sends it to an open Gemini tab for AI reorganization, and renders the result as an interactive three-level tree.

> **Injection strategy (important — learned the hard way).** The `/video/BVxxxx` page renders its whole right column with `@bilibili/jinkela-core`, which continuously reconciles that subtree by child index. The reconcile range reaches all the way up to `.right-container` itself — inserting any foreign node anywhere inside the right column (`#danmukuBox`, `.right-container-inner`, or even `.right-container`) corrupts jinkela's index-based management (`insertUpAvatar` / `arr[i].style` crashes that cascade into broken image loading) and the node gets diffed away on the next reconcile (panel "flashes then disappears"). A manual probe survived only because it was inserted *after* jinkela finished mounting; the content script injects during `interactive`, i.e. mid-mount, so it always crashed.
>
> Therefore injection is **mode-split** by page (`PanelController.resolveMode()`):
> - **`/video/*` → overlay mode.** The panel is appended to `document.body` (outside jinkela and outside the biliMirror `#mirror-vdcon` subtree — the only host safe at any timing) with `position: fixed`, and a `reposition()` routine (bound to scroll/resize + a 500ms fallback timer) keeps it aligned to the **danmaku box** (`#danmukuBox`) bounding rect (left/width/top), so it sits right over the top of the danmaku list. `#danmukuBox` is a read-only anchor here — never an insertion target.
> - **`/list/watchlater` → inline mode.** This is a different, non-jinkela page bundle (which is why in-flow injection broke `/video/*` but not watchlater), so the panel is inserted in-flow as the previous sibling of `#danmukuBox`, `position: relative`.
>
> The panel DOM is always built with `createElement` (no stray whitespace text nodes) for general robustness against host-page DOM serializers (biliMirror).

## Three-Segment Architecture

Subtitle retrieval (Bilibili) and AI processing (Gemini) happen in separate browser origins. Only the background service worker can bridge them.

```
[Bilibili CS] ──ORGANIZE + prompt/track──> [Background SW] ──PROMPT──> [Gemini CS]
      ▲                                       │                          │
      └──────── Outline ─────────────────────┘ <──── RESPONSE text ─────┘
```

## Module Responsibilities

### Bilibili Content Script (`src/bilibili/`)

| Class | Role |
|---|---|
| `VideoPageDetector` | Detect playback page URLs, parse `bvid`/`cid`, observe SPA route changes |
| `PanelController` | Create/inject BiliMark panel DOM, drive state machine |
| `SubtitleService` | Call Bilibili subtitle API, parse into `SubtitleTrack` |
| `OutlineGenerator` | Build prompt, send prompt + source track to background SW |
| `OutlineTreeView` | Render three-level collapsible outline tree |
| `SubtitleListView` | Render raw subtitle cue list during loading |
| `PlayerController` | Seek `<video>.currentTime` to a given timestamp |

### Background Service Worker (`src/background/`)

| Class | Role |
|---|---|
| `OrganizeOrchestrator` | Handle ORGANIZE messages, coordinate tab manager and Gemini CS |
| `AiTabManager` | Open/reuse Gemini tab in background; manage readiness handshake and close extension-opened tabs after use |

### Gemini Content Script (`src/gemini/`)

| Class | Role |
|---|---|
| `GeminiAdapter` | Thin wrapper over JARVIS DOM provider; implements `AiSiteAdapter` |

### Vendor (`src/vendor/jarvis-dom-chat/`)

Copied source files from the JARVIS project — the proven Gemini DOM automation layer:
- `domChatCore.ts` — DOM selectors, input injection, response extraction
- `domChatObserver.ts` — `injectPrompt`, `observeReply`
- `geminiMessageSerializer.ts` — Gemini reply text extraction

## Domain Types (`src/types/`)

```
SubtitleCue { startMs: number; text: string }
SubtitleTrack { cues: SubtitleCue[] }
OutlineNode { title: string; text: string; startMs: number; children: OutlineNode[] }
Outline { nodes: OutlineNode[] }
AiSiteAdapter { fillPrompt; submit; awaitResponse; extractText }
```

## Key Design Decisions

| # | Decision |
|---|---|
| D1 | MV3 three-segment: Bilibili CS ↔ Background SW ↔ Gemini CS |
| D2 | Reuse JARVIS Gemini DOM provider (copy source, no npm package) |
| D3 | Gemini runs as a background tab (`active: false`); reuse existing tab if open |
| D4 | Timestamp contract: prompt uses `[mm:ss]` prefix; parser treats AI timestamps as hints and reconciles them against source subtitle cues |
| D5 | `AiSiteAdapter` interface isolates Gemini DOM coupling; init ships `GeminiAdapter` only |

## Message Protocol

| Message | Direction | Payload |
|---|---|---|
| `ORGANIZE` | Bilibili CS → Background SW | `{ prompt: string, track: SubtitleTrack }` |
| `PROMPT` | Background SW → Gemini CS | `{ prompt: string }` |
| `RESPONSE` | Gemini CS → Background SW | `{ text: string }` |
| `READY` | Gemini CS → Background SW | `{}` |

## Permissions

- `tabs`, `scripting`
- Host: `*://*.bilibili.com/*`, `*://gemini.google.com/*`
