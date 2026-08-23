# BiliMark — Bilibili Video Subtitle Outline Panel (init)

[中文](init.zh-CN.md)

## Original Requirement

I want to build a browser extension. Its primary function is to add a panel above the **danmaku list** on the right side of a Bilibili video detail page (primarily when entering from Watch Later, but other video detail pages should also be supported). The panel is used to display:

1. An outline in a tree structure that can be expanded level by level to detailed text. The data comes from subtitles provided by Bilibili. Chapter titles may summarize, but the lowest-level paragraphs should stay as faithful as possible to the original subtitles, with only minimal editing for obvious fluency issues.
2. Tree nodes that can be clicked to seek to the corresponding point in the video.
3. A downloadable Markdown file expressed as a collapsible tree and compatible with Obsidian.

## User Value

For viewers of **knowledge-oriented or explanatory long-form videos**—courses, lectures, technical talks, and podcast-style videos—BiliMark addresses three pain points:

- **No overall picture** → Use a tree outline to grasp the video structure quickly and decide whether or what to watch.
- **Cannot find key moments** → Click an outline node to jump to its timestamp instead of scrubbing the timeline.
- **Nothing retained after watching** → In a future iteration, export Markdown notes to Obsidian.

The core proposition is to turn a backlog in Watch Later into skimmable knowledge cards.

## Detailed Requirements

### Scope

**Boundaries**

- Target pages: all Bilibili video detail **playback pages**, including playback pages opened from Watch Later. Do not change the Watch Later list page itself.
- Injection point: an independent block **above the danmaku list** in the right sidebar.
- Data source: Bilibili AI-generated or manual subtitles for the current video.
- Output: a **three-level outline**—(1) chapter, a short summarizable title; (2) paragraph summary, a short summarizable title; and (3) detailed content that remains close to the original subtitles. Every node includes a video timestamp.
- AI organization: use the **JARVIS DOM model approach** to control a browser tab already signed in to **Gemini** (`gemini.google.com`), without an API key. Reuse the existing Gemini DOM model provider in JARVIS instead of building it from scratch.

**Non-goals (init)**

- Markdown export as an Obsidian collapsible tree — deferred to a future change.
- Sentence-level granularity — stop at paragraph level.
- Persistent outline caching — regenerate each time the page is entered.
- Multiple AI services — init supports Gemini only; ChatGPT and Claude are future work.
- Videos without subtitles — show that the feature is unavailable.

### UI Description

Inject the panel above the danmaku list. It is **collapsed by default**:

```text
┌─────────────────────────────┐
│ ▸ BiliMark            [↻]    │  ← Header: only this row is visible when collapsed
├─────────────────────────────┤  ← Body is visible only when expanded
│ <status / outline tree / subtitle list> │
└─────────────────────────────┘
```

- **Header**: when collapsed, show only `BiliMark` and the `▸` arrow. When expanded, the arrow changes to `▾` and a **Regenerate ↻** action appears on the right.
- **Body states**:
  1. **No subtitles** → show a muted “No subtitles; BiliMark is unavailable” notice.
  2. **Generating** → show a “Organizing subtitles with AI…” loading message above a flat list of raw subtitles. Each item shows a timestamp and can be clicked to seek.
  3. **Generated** → replace the raw subtitle list with an **outline tree**:
     - Chapter node: `▸ Chapter title  00:00`
     - Paragraph-summary node after expansion: `▸ Paragraph summary title  03:12`
     - Detail node after a further expansion: `Smoothed paragraph text…  03:12`
     - Display a timestamp at the end of each row; every level can be expanded or collapsed.
  4. **Failure** → show an error message and a **Retry** action.

### Interaction Flow

1. Enter a video playback page → inject the panel in its **collapsed** state and show only `BiliMark`.
2. Click the header to expand:
   - **Subtitles available** → automatically start generation on the first expansion: fetch subtitles → open or reuse a Gemini tab in the background → send timestamp-anchored subtitles → read the response → render the outline tree. Show the raw subtitle list and loading state during generation.
   - **No subtitles** → show that the feature is unavailable; do not call the AI.
3. Click the **text** of a chapter or paragraph node → seek the video to the node’s start time.
4. Click the **arrow** before a node → only expand or collapse its children; do not seek.
5. Click a **raw subtitle** while generating → seek the video to that subtitle’s timestamp.
6. Click **Regenerate ↻** → run the organization flow again.
7. **No caching**: regenerate each time the page is entered.

## Recommended Implementation

### Architecture: MV3 Three-Segment Design

The JARVIS DOM approach needs to retrieve data on Bilibili and control the DOM on Gemini, which are two different origins. The background service worker must relay between them because it is the only context that can see both pages.

```text
[Bilibili playback-page content script] ──ORGANIZE──> [background SW] ──prompt──> [Gemini content script]
        ▲                                    │                              │
        └──────── outline text ──────────────┘ <──────── response text ─────┘
```

**Modules and responsibilities**

- **Bilibili content script**
  - `VideoPageDetector`: identifies playback pages, parses `bvid`/`cid`, and observes SPA route changes to reset the panel when the video changes.
  - `PanelController`: injects the panel and manages its state machine: collapsed / generating / outline / no subtitles / failure.
  - `SubtitleService`: calls Bilibili’s subtitle endpoint and parses its response into `SubtitleTrack`.
  - `OutlineGenerator`: builds a prompt from timestamp-anchored subtitles, sends it through the background worker, and parses the AI response into `Outline`.
  - `OutlineTreeView` / `SubtitleListView`: render the outline tree and raw subtitle list respectively, emitting “node → timestamp” events.
  - `PlayerController`: sets `<video>.currentTime` to the requested time.
- **Background service worker**
  - `OrganizeOrchestrator`: handles `ORGANIZE` requests, coordinates work, and returns errors.
  - `AiTabManager`: finds, opens, or reuses a Gemini tab in the background (`tabs.create({ active: false })`) and performs a readiness handshake.
- **Gemini content script**
  - `AiSiteAdapter` (interface) and `GeminiAdapter` (implementation): a thin wrapper around JARVIS’s existing Gemini DOM model provider, exposing `fillPrompt / submit / awaitResponse / extractText`. Init implements Gemini only.
- **Domain model**
  - `SubtitleCue { startMs, text }` → `SubtitleTrack`
  - `OutlineNode { title, text, startMs, children[] }` → `Outline`, with chapter → paragraph summary → detail text levels.

**Key design considerations and risks**

- **Timestamps must flow through the entire pipeline**: each subtitle in the prompt has an `[mm:ss]` prefix. Gemini is asked to return a start time for every chapter and paragraph; the parser then aligns it with original subtitle cues. This contract makes click-to-seek possible.
- **Background-tab throttling**: browsers may throttle timers and rendering when Gemini is not foregrounded, slowing DOM capture. Init starts with a background tab and can fall back later if throttling occurs.
- **Readiness handshake**: a newly opened Gemini page must wait until its content script is injected and its input is ready before receiving the prompt.
- **Fragile DOMs**: Gemini and Bilibili page changes can break the implementation. Keep their coupling isolated in `GeminiAdapter` and `SubtitleService` respectively.
- This init design becomes the baseline for `ARCHITECTURE.md` and the global `workspace.dsl` class diagram.

### Key Mermaid Class Diagram

```mermaid
classDiagram
namespace BilibiliPage {
    class VideoPageDetector {
        <<page detection / injection bootstrap>>
    }
    class PanelController {
        <<panel state machine>>
    }
    class SubtitleService {
        <<subtitle retrieval>>
    }
    class OutlineGenerator {
        <<prompt building / parsing>>
    }
    class OutlineTreeView {
        <<outline rendering>>
    }
    class SubtitleListView {
        <<raw subtitle rendering>>
    }
    class PlayerController {
        <<video seeking>>
    }
}
namespace Background {
    class OrganizeOrchestrator {
        <<organization orchestration>>
    }
    class AiTabManager {
        <<Gemini background-tab management>>
    }
}
namespace GeminiPage {
    class GeminiAdapter {
        <<thin JARVIS provider wrapper>>
    }
    class GeminiDomProvider {
        <<existing JARVIS implementation>>
    }
}
namespace Domain {
    class SubtitleTrack {
        <<subtitle-cue collection>>
    }
    class Outline {
        <<chapter-to-paragraph tree>>
    }
}

VideoPageDetector ..> PanelController : create
PanelController ..> SubtitleService : consume
PanelController ..> OutlineGenerator : consume
PanelController ..> PlayerController : consume
PanelController ..> OutlineTreeView : render
PanelController ..> SubtitleListView : render
SubtitleService ..> SubtitleTrack : create
OutlineGenerator ..> SubtitleTrack : consume
OutlineGenerator ..> Outline : create
OutlineGenerator ..> OrganizeOrchestrator : consume
OutlineTreeView ..> Outline : render
SubtitleListView ..> SubtitleTrack : render
OrganizeOrchestrator ..> AiTabManager : consume
OrganizeOrchestrator ..> GeminiAdapter : consume
GeminiAdapter ..> GeminiDomProvider : consume
```

## Acceptance Criteria

Use these criteria for later end-to-end testing of completeness and correctness:

| Action | Expected result |
|---|---|
| Open a playback page for a video with subtitles | A collapsed BiliMark panel appears above the danmaku list and shows only its title. |
| Expand the title on a video with subtitles | Enter the generating state: show the loading message and a flat, timestamped raw-subtitle list; open or reuse a Gemini tab in the background. |
| Click a raw subtitle while generating | The video seeks to that subtitle’s timestamp. |
| Generation completes | The raw-subtitle list is replaced by a three-level chapter → paragraph summary → detail outline tree with timestamps. |
| Click a chapter or paragraph node’s text | The video seeks to the node’s start timestamp. |
| Click a node’s arrow | Only expand or collapse child nodes; do not seek. |
| Open and expand a video without subtitles | Show an unavailable/no-subtitle notice and do not call the AI. |
| Click **Regenerate** | Run the organization flow again and refresh the outline tree. |
| Re-enter the same video | Generate again; init does not cache results. |
