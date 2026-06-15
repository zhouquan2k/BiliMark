## Context

BiliMark is a brand-new MV3 Chrome extension. There is no existing codebase — this design establishes the project baseline architecture. The key constraint is that subtitle retrieval (Bilibili) and AI processing (Gemini) happen in two separate browser origins, and only the background service worker can bridge them. The Gemini DOM automation layer is already implemented in the JARVIS project and must be reused.

## Goals / Non-Goals

**Goals:**

- Establish the pnpm monorepo structure for the BiliMark extension.
- Inject a collapsible BiliMark panel above the danmaku list on Bilibili playback pages.
- Fetch Bilibili subtitle tracks and display raw subtitles during loading.
- Drive a background Gemini tab (via JARVIS DOM provider) to reorganize subtitles into a three-level outline.
- Render the outline as a collapsible tree with per-node video seek.
- Become the baseline for `ARCHITECTURE.md` and `workspace.dsl`.

**Non-Goals:**

- Markdown export / Obsidian integration (future change).
- Outline caching / persistence (future change).
- ChatGPT / Claude adapter (future change).
- Sentence-level outline granularity.

## Decisions

### D1: MV3 Three-Segment Architecture

**Decision**: Split responsibilities across three execution contexts — Bilibili content script, background service worker, and Gemini content script.

**Rationale**: Content scripts are sandboxed per origin. The Bilibili CS cannot reach the Gemini tab's DOM, and the Gemini CS cannot reach Bilibili's player. The background SW is the only context that can address both tabs simultaneously, making it the natural message broker.

**Alternative considered**: Injecting all logic into a single content script with `fetch()` calls to Gemini's API — rejected because Gemini has no public API; the DOM automation approach requires a real browser tab.

```
[Bilibili CS] ──ORGANIZE + prompt/track──> [Background SW] ──prompt──> [Gemini CS]
      ▲                                       │                          │
      └──────── Outline ─────────────────────┘ <──── response text ─────┘
```

### D2: Reuse JARVIS Gemini DOM Provider

**Decision**: `GeminiAdapter` is a thin wrapper over JARVIS's existing Gemini DOM model provider. No new DOM selectors or response-scraping logic is written for init.

**Rationale**: JARVIS already solves the hard problem of driving Gemini via browser DOM (input injection, submit, streaming response capture). Duplicating this is wasteful and creates two diverging implementations to maintain when Gemini's DOM changes.

**Alternative considered**: Writing a fresh Gemini adapter — rejected to avoid duplication and because JARVIS's implementation is proven.

### D3: Background Tab for Gemini (simplest approach)

**Decision**: Open Gemini as a background tab (`chrome.tabs.create({ active: false })`). Reuse an existing Gemini tab if one is already open. Tabs opened by the extension are treated as temporary and are closed automatically when the generation run finishes; reused user tabs remain open.

**Rationale**: Simplest viable approach. Avoids a minimized window (more complex window management). The background tab remains in the tab strip but does not steal focus.

**Alternative considered**: `chrome.offscreen` — rejected; it cannot load third-party origins. Minimized window — deferred as a follow-up if throttling proves problematic.

### D4: Timestamp Contract Between Prompt and Parser

**Decision**: Subtitles are formatted with `[mm:ss]` prefixes in the prompt. The prompt instructs Gemini to output each chapter/paragraph/detail heading prefixed with its start timestamp in the same `[mm:ss]` format. Chapter titles and paragraph-summary titles may summarize, but detail text must stay close to the original subtitle wording with only minimal smoothing. The parser treats Gemini's timestamps as hints and reconciles final `OutlineNode.startMs` values against the source subtitle cues.

**Rationale**: Without timestamps in the AI response, seek-on-click is impossible. However, trusting AI-written timestamps verbatim is brittle, and letting the model freely rewrite paragraph text makes bottom-level nodes drift into summary language. Embedding the contract in the prompt while re-grounding timestamps on source cues keeps the UI navigable and the lowest layer closer to the original subtitles.

### D5: `AiSiteAdapter` Interface

**Decision**: Define an `AiSiteAdapter` interface (`fillPrompt / submit / awaitResponse / extractText`) that `GeminiAdapter` implements. Init ships only `GeminiAdapter`.

**Rationale**: Isolates Gemini-specific DOM coupling behind a stable interface. Future ChatGPT/Claude adapters add new implementations without touching the orchestration layer.

## Class Diagram

```mermaid
classDiagram
namespace BilibiliPage {
    class VideoPageDetector {
        <<识别页/引导注入>>
        +detectVideoPage() bvid
        +onRouteChange(cb)
    }
    class PanelController {
        <<面板状态机>>
        +setState(state)
        -state: collapsed|loading|outline|noSubtitle|error
    }
    class SubtitleService {
        <<取字幕>>
        +fetchTrack(bvid, cid) SubtitleTrack
    }
    class OutlineGenerator {
        <<拼prompt/解析>>
        +generate(track) Outline
        -buildPrompt(track) string
        -parseResponse(text) Outline
    }
    class OutlineTreeView {
        <<渲染提纲树>>
        +render(outline) HTMLElement
        +onNodeClick(cb)
    }
    class SubtitleListView {
        <<渲染原始字幕>>
        +render(track) HTMLElement
        +onCueClick(cb)
    }
    class PlayerController {
        <<控制视频跳转>>
        +seekTo(ms)
    }
}
namespace Background {
    class OrganizeOrchestrator {
        <<整理编排>>
        +handleOrganize(subtitles) outline
    }
    class AiTabManager {
        <<管理Gemini后台标签页>>
        +getOrCreateTab() tabId
        +waitUntilReady(tabId)
    }
}
namespace GeminiPage {
    class AiSiteAdapter {
        <<接口>>
        +fillPrompt(text)
        +submit()
        +awaitResponse() string
    }
    class GeminiAdapter {
        <<JARVIS provider薄封装>>
    }
    class JarvisGeminiProvider {
        <<JARVIS已有实现>>
    }
}
namespace Domain {
    class SubtitleTrack {
        <<字幕条集合>>
        +cues: SubtitleCue[]
    }
    class SubtitleCue {
        +startMs: number
        +text: string
    }
    class Outline {
        <<章节→段落树>>
        +nodes: OutlineNode[]
    }
    class OutlineNode {
        +title: string
        +text: string
        +startMs: number
        +children: OutlineNode[]
    }
}

VideoPageDetector ..> PanelController : create
PanelController ..> SubtitleService : consume
PanelController ..> OutlineGenerator : consume
PanelController ..> PlayerController : consume
PanelController ..> OutlineTreeView : render
PanelController ..> SubtitleListView : render
SubtitleService ..> SubtitleTrack : create
SubtitleTrack *-- SubtitleCue
OutlineGenerator ..> SubtitleTrack : consume
OutlineGenerator ..> Outline : create
OutlineGenerator ..> OrganizeOrchestrator : consume
OutlineTreeView ..> Outline : render
SubtitleListView ..> SubtitleTrack : render
Outline *-- OutlineNode
OrganizeOrchestrator ..> AiTabManager : consume
OrganizeOrchestrator ..> AiSiteAdapter : consume
GeminiAdapter ..|> AiSiteAdapter
GeminiAdapter ..> JarvisGeminiProvider : consume
```

## Risks / Trade-offs

- **[Risk] Gemini background tab throttling** → Browsers throttle timers and rendering in non-active tabs. If response capture hangs, consider switching the tab to foreground briefly or using a minimized window. Mitigation: `AiTabManager.waitUntilReady()` uses message-based ready signaling, not `setTimeout` polling.

- **[Risk] Gemini / Bilibili DOM changes break adapters** → Both sites can update their DOM at any time. Mitigation: `GeminiAdapter` delegates entirely to JARVIS's provider (single point of maintenance); `SubtitleService` wraps the subtitle API call in isolation.

- **[Risk] Timestamp parsing contract fragility** → Gemini may omit timestamps or return approximate ones. Mitigation: treat returned timestamps as hints, then reconcile node times against the source subtitle cues with text-based matching and cue-alignment fallback.

- **[Risk] SPA navigation not detected** → Bilibili is a SPA; navigating between videos does not reload the page. `VideoPageDetector` must observe `history.pushState`/`popstate` and reset the panel on route change.

- **[Trade-off] No caching** → Every page load re-runs the full AI pipeline. Accepted for init simplicity; caching is a future change.

## Migration Plan

This is the initial change — no migration required. The extension is installed from source via `pnpm --filter extension build` and loaded unpacked in Chrome.

## Open Questions

- **JARVIS integration path**: Does JARVIS expose its Gemini DOM provider as an importable npm package, or does BiliMark copy/reference its source? This determines the monorepo workspace structure.
- **Subtitle API auth**: Does Bilibili's subtitle endpoint require authentication cookies available in the content script context, or must the background SW make the request?

---

## 中文版

## 背景

BiliMark 是全新的 MV3 Chrome 扩展，无现有代码库——本设计是项目架构基线。核心约束是：字幕获取（B 站）和 AI 处理（Gemini）分属两个浏览器源，只有 background service worker 能同时访问两个标签页。Gemini DOM 自动化层已在 JARVIS 项目中实现，必须复用。

## 目标 / 非目标

**目标：**

- 建立 BiliMark 扩展的 pnpm monorepo 结构。
- 在 B 站播放页弹幕列表上方注入可折叠 BiliMark 面板。
- 获取 B 站字幕轨道，加载期间显示原始字幕。
- 通过 JARVIS DOM provider 驱动后台 Gemini 标签页整理字幕为三层提纲。
- 以可折叠树渲染提纲，节点点击跳转视频。
- 成为 `ARCHITECTURE.md` 和 `workspace.dsl` 的架构基线。

**非目标：**

- Markdown 导出 / Obsidian 集成（后续 change）。
- 提纲缓存 / 持久化（后续 change）。
- ChatGPT / Claude 适配器（后续 change）。
- 句子级提纲粒度。

## 关键决策

### D1：MV3 三段式架构

B 站 CS 无法直接访问 Gemini 标签页 DOM，background SW 是唯一能同时寻址两个标签页的上下文，天然充当消息中转。

### D2：复用 JARVIS Gemini DOM Provider

`GeminiAdapter` 是 JARVIS 已有 Gemini DOM model provider 的薄封装，不为 init 编写新的 DOM 选择器或响应抓取逻辑。避免重复实现并减少维护负担。

### D3：后台标签页承载 Gemini（最简方案）

`chrome.tabs.create({ active: false })` 打开 Gemini 为后台标签页；已有 Gemini 标签页则复用。由扩展本次流程新打开的标签页在使用完成后自动关闭；复用的用户既有标签页保持打开。

### D4：Prompt 与解析器的时间戳契约

字幕以 `[mm:ss]` 前缀格式投喂给 Gemini，要求其按“章节 → 段落概括 → 详细内容”的三层结构输出，并在每个章节/概括/详细内容节点前带回 `[mm:ss]` 时间戳。章节标题和段落概括允许概括，但详细内容必须尽量贴近原字幕，只做最小顺句。解析时将 Gemini 返回的时间戳视为线索，并结合原始字幕条校正 `OutlineNode.startMs`。

### D5：`AiSiteAdapter` 接口

定义 `AiSiteAdapter` 接口隔离 Gemini 特定的 DOM 耦合；init 仅实现 `GeminiAdapter`，后续 ChatGPT/Claude 适配器只需新增实现。

## 风险 / 权衡

- **Gemini 后台标签页节流** → 浏览器会节流非活跃标签页的计时器，可能拖慢响应抓取。`AiTabManager` 采用消息握手而非轮询检测就绪状态。
- **Gemini / B 站 DOM 变更** → `GeminiAdapter` 完全委托给 JARVIS provider；`SubtitleService` 隔离字幕 API 调用。
- **时间戳解析契约脆弱** → Gemini 可能不遵循 `[mm:ss]` 输出格式，或返回近似时间；降级策略：基于段落文本匹配原始字幕条，再回退到最近字幕条对齐。
- **SPA 路由未检测** → B 站为 SPA，切换视频不刷新页面；`VideoPageDetector` 监听 `history.pushState`/`popstate` 并重置面板。
- **无缓存权衡** → 每次进页面重跑 AI 流程；init 接受此代价，缓存留后续 change。

## 待解问题

- **JARVIS 集成方式**：JARVIS 是否以 npm 包形式暴露 Gemini DOM provider，还是 BiliMark 直接引用其源码？决定 monorepo workspace 结构。
- **字幕 API 鉴权**：B 站字幕接口是否需要登录 Cookie？决定请求由 content script 还是 background SW 发起。
