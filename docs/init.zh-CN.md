# BiliMark — B 站视频字幕提纲面板（init）

[English](init.md)

## 原始需求

我想开发一个浏览器的插件。主要功能是能为 b 站的视频（主要是从"稍后再看"中进入，但也希望其他视频详情页支持）详情的右侧"弹幕列表"的上方加上一个块。用于显示：

1. 提纲，树形结构，可逐层展开到详细的文本，数据来源于 b 站提供的字幕；其中章节可以概括，但最底层段落应尽量忠实于原字幕，只在明显不通顺处做最小必要整理。
2. 可以点击树节点定位到视频的对应位置。
3. 能下载 md 文件，表达为可折叠的树形结构（兼容 obsidian）。

## 用户价值

面向**知识类 / 讲解类长视频**（课程、讲座、技术分享、播客式视频）的观众，解决三个痛点：

- **看不到全貌** → 用树形提纲快速掌握视频结构，决定要不要看 / 看哪段。
- **找不到重点位置** → 点击提纲节点跳转到对应时间，免去拖进度条。
- **看完留不下来** → （后续）一键导出 Markdown 笔记沉淀到 Obsidian。

主打把"稍后再看"积压清单变成可速读的知识卡片。

## 详细需求

### 需求范围

**边界**

- 作用页面：所有 B 站视频详情**播放页**（含从"稍后再看"进入的播放页）；不针对"稍后再看"列表页做任何改动。
- 注入位置：右侧栏**弹幕列表上方**，独立区块。
- 数据源：该视频的 B 站 AI / 人工字幕。
- 整理产物：**三层提纲**——① 章节（短标题，可概括）→ ② 段落概括（短标题，可概括）→ ③ 详细内容（尽量贴近原字幕的文本），每个节点带视频时间点。
- AI 整理方式：采用 **JARVIS 的 DOM model 方案**，接管浏览器内已登录的 **Gemini**（gemini.google.com）标签页完成整理，不走 API Key。**复用 JARVIS 工程已有的 Gemini DOM model provider，不从零实现。**

**非目标（init）**

- ❌ 导出 Markdown（Obsidian 折叠树）——留后续 change。
- ❌ 句子级最细层级（只到段落）。
- ❌ 提纲持久化缓存（每次进页面重新生成）。
- ❌ 多 AI 服务（init 只适配 Gemini；ChatGPT / Claude 留后续）。
- ❌ 无字幕视频（提示不可用即可）。

### 界面描述（UI）

面板注入在弹幕列表上方，**默认折叠**：

```
┌─────────────────────────────┐
│ ▸ BiliMark            [↻]    │  ← 标题栏（默认折叠，只显示这一行）
├─────────────────────────────┤  ← 展开后才显示 body
│ <状态区 / 提纲树 / 字幕列表> │
└─────────────────────────────┘
```

- **标题栏**：折叠态仅 `BiliMark` + 箭头 `▸`；展开后箭头变 `▾`，右侧出现「重新生成 ↻」。
- **body 状态**：
  1. **无字幕** → 灰字提示"暂无字幕，BiliMark 不可用"。
  2. **生成中** → 顶部 loading 文案"正在通过 AI 整理字幕…" + 下方**原始字幕平铺列表**（逐条带时间戳，可点击跳转）。
  3. **已生成** → **提纲树**，替换原始字幕列表：
     - 章节节点：`▸ 章节标题  00:00`
     - 段落概括节点（展开后）：`▸ 段落概括标题  03:12`
     - 详细内容节点（再展开后）：`整理后的通顺段落文本…  03:12`
     - 行末显示时间戳；可逐层折叠 / 展开。
  4. **失败** → 错误提示 + 「重试」。

### 交互逻辑

1. 进入视频播放页 → 面板以**折叠态**注入，仅显示 `BiliMark`。
2. 点击标题展开：
   - **有字幕 → 首次展开即自动开始生成**（取字幕 → 后台打开 / 复用 Gemini 标签页 → 投喂带时间锚点的字幕 → 读回 → 渲染提纲树）；生成期间展示原始字幕列表 + loading。
   - **无字幕 → 提示不可用**，不触发 AI。
3. 点击章节 / 段落**节点文本** → 视频跳转到该节点起始时间。
4. 点击节点前**箭头** → 仅展开 / 折叠子节点，不跳转。
5. 生成中点击某条**原始字幕** → 视频跳转到该字幕时间点。
6. 点击「重新生成 ↻」→ 重跑整理流程。
7. **不缓存**：每次进入页面重新生成。

## 推荐实现方案

### 架构设计（MV3 三段式）

JARVIS DOM 方案需"在 B 站页面取数 + 在 Gemini 页面接管 DOM"，跨了两个源，必须由 background service worker 居中转发——**只有 background 能同时看到两个页面**。

```
[B站播放页 content script] ──ORGANIZE──> [background SW] ──prompt──> [Gemini content script]
        ▲                                    │                              │
        └──────── outline 文本 ──────────────┘ <──────── 回答文本 ─────────┘
```

**模块与职责**

- **B 站侧 content script**
  - `VideoPageDetector`：识别播放页、解析 `bvid/cid`、监听 SPA 路由切换（换视频时重置面板）。
  - `PanelController`：注入面板、管理状态机（折叠 / 生成中 / 提纲 / 无字幕 / 失败）。
  - `SubtitleService`：调 B 站字幕接口，解析为 `SubtitleTrack`。
  - `OutlineGenerator`：用带时间锚点的字幕拼 prompt → 经 background 请求 → 解析 AI 回答为 `Outline`。
  - `OutlineTreeView` / `SubtitleListView`：分别渲染提纲树、原始字幕列表，向上发"节点 → 时间点"事件。
  - `PlayerController`：把 `<video>.currentTime` 跳到指定时间。
- **background service worker**
  - `OrganizeOrchestrator`：处理 ORGANIZE 请求、调度、错误回传。
  - `AiTabManager`：**后台标签页**方式定位 / 打开 / 复用 Gemini 标签页（`tabs.create({active:false})`），就绪握手。
- **Gemini 侧 content script**
  - `AiSiteAdapter`（接口）+ `GeminiAdapter`（实现）：对 **JARVIS 已有 Gemini DOM model provider** 的薄封装，提供 `fillPrompt / submit / awaitResponse / extractText`。init 仅实现 Gemini。
- **领域模型**
  - `SubtitleCue { startMs, text }` → `SubtitleTrack`
  - `OutlineNode { title, text, startMs, children[] }` → `Outline`（章节 → 段落概括 → 详细内容三层）。

**关键设计点 / 风险**

- **时间锚点贯穿全程**：prompt 中每段字幕带 `[mm:ss]`，要求 Gemini 输出时把每个章节 / 段落起始时间带回，但解析时会再用原始字幕条校正时间。这是"点击跳转"成立的前提与解析契约。
- **后台标签页节流**：Gemini 不在前台时计时器 / 渲染会被浏览器节流，可能拖慢 DOM 抓取。init 先用后台标签页跑通，遇节流再降级（最小化独立窗口留后续）。
- **就绪握手**：新开的 Gemini 页需等 content script 注入完成 + 输入框可用后再投喂 prompt。
- **DOM 易变**：Gemini / B 站改版会脆，相关逻辑分别隔离在 `GeminiAdapter`（复用 JARVIS）与 `SubtitleService` 内单点维护。
- 本设计为 init，将成为 `ARCHITECTURE.md` / `workspace.dsl` 全局类图的基线。

### 关键类 Mermaid 类图

```mermaid
classDiagram
namespace BilibiliPage {
    class VideoPageDetector {
        <<识别页/引导注入>>
    }
    class PanelController {
        <<面板状态机>>
    }
    class SubtitleService {
        <<取字幕>>
    }
    class OutlineGenerator {
        <<拼prompt/解析>>
    }
    class OutlineTreeView {
        <<渲染提纲树>>
    }
    class SubtitleListView {
        <<渲染原始字幕>>
    }
    class PlayerController {
        <<控制视频跳转>>
    }
}
namespace Background {
    class OrganizeOrchestrator {
        <<整理编排>>
    }
    class AiTabManager {
        <<管理Gemini后台标签页>>
    }
}
namespace GeminiPage {
    class GeminiAdapter {
        <<JARVIS provider 薄封装>>
    }
    class GeminiDomProvider {
        <<JARVIS 已有实现>>
    }
}
namespace Domain {
    class SubtitleTrack {
        <<字幕条集合>>
    }
    class Outline {
        <<章节→段落树>>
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

## 验收标准

用于后续 e2e 测试验证需求实现是否完整、正确：

| 动作 | 预期响应 |
|---|---|
| 打开有字幕的视频播放页 | 弹幕列表上方出现折叠的 BiliMark 面板，仅显示标题 |
| 点击标题展开（有字幕） | 进入"生成中"：显示 loading 文案 + 原始字幕平铺列表（带时间戳），并后台打开 / 复用 Gemini 标签页 |
| 生成中点击某条原始字幕 | 视频跳转到该字幕时间点 |
| 生成完成 | 原始字幕列表替换为章节 → 段落概括 → 详细内容三层提纲树，每节点带时间戳 |
| 点击章节 / 段落节点文本 | 视频跳转到该节点起始时间 |
| 点击节点前箭头 | 仅展开 / 折叠子节点，视频不跳转 |
| 打开无字幕视频并展开 | 显示"暂无字幕，不可用"，不触发 AI |
| 点击「重新生成」 | 重跑整理流程，刷新提纲树 |
| 再次进入同一视频 | 重新生成（init 不缓存） |
