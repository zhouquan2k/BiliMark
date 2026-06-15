## Why

Knowledge-heavy Bilibili videos (lectures, courses, tech talks) are hard to navigate: viewers have no structural overview, waste time scrubbing for specific segments, and retain nothing after watching. BiliMark turns a video's raw subtitles into an AI-organized, interactive outline panel — right where the viewer already looks.

## What Changes

- **New browser extension** (MV3, Chromium): BiliMark is created from scratch as a pnpm monorepo with an `extension` package.
- **Panel injection**: A collapsible "BiliMark" panel is injected above the danmaku list on every Bilibili video playback page.
- **Subtitle fetch**: The extension fetches the video's AI/manual subtitle track via Bilibili's subtitle API.
- **AI outline generation**: Subtitles (with timestamps) are sent to an open Gemini browser tab (managed as a background tab) for reorganization into a three-level chapter → paragraph-summary → detail outline. Reuses JARVIS's existing Gemini DOM model provider — no new DOM automation written.
- **Temporary tab cleanup**: If BiliMark opens a Gemini tab for a generation run, it closes that tab automatically after the run finishes; reused user tabs stay open.
- **Interactive outline tree**: The outline renders as a collapsible tree; clicking a node seeks the video to that timestamp.
- **Loading state with raw subtitles**: While AI is generating, the raw subtitle list is shown (clickable for seek) alongside a loading indicator.

## Capabilities

### New Capabilities

- `panel-injection`: Collapsible BiliMark panel injected above danmaku list on Bilibili playback pages; manages all UI states (collapsed / loading / outline / no-subtitle / error).
- `subtitle-fetch`: Fetch and parse Bilibili AI/manual subtitle tracks for the current video; detect missing subtitles.
- `ai-outline-generation`: Drive Gemini (via JARVIS DOM provider, background tab) to reorganize timestamped subtitles into a chapter → paragraph outline; parse response back into structured data.
- `outline-tree-view`: Render the three-level outline as an interactive collapsible tree with timestamp seek on node click.
- `video-seek`: Seek the Bilibili video player to a given timestamp in response to outline node or subtitle item clicks.

### Modified Capabilities

*(None — this is the initial change; no existing specs.)*

## Impact

- **New packages**: `extension/` (MV3 content scripts, background SW, manifest); shared domain types.
- **External dependency**: JARVIS Gemini DOM model provider (consumed, not modified).
- **Permissions required**: `tabs`, `scripting`, host permissions for `*.bilibili.com` and `gemini.google.com`.
- **No backend**: All logic runs client-side in the browser extension.

---

## 中文版

### 为什么

知识类 B 站视频（讲座、课程、技术分享）难以导航：观众缺乏结构全览，找片段靠拖进度条，看完也留不下内容。BiliMark 把视频原始字幕转化为 AI 整理的可交互提纲面板，直接注入在观众已有的视觉焦点处。

### 变更内容

- **新建浏览器扩展**（MV3，Chromium）：BiliMark 从零创建，pnpm monorepo，含 `extension` 包。
- **面板注入**：在所有 B 站视频播放页弹幕列表上方注入可折叠的 BiliMark 面板。
- **字幕获取**：通过 B 站字幕 API 获取当前视频的 AI / 人工字幕轨道。
- **AI 提纲生成**：将带时间戳的字幕发送给后台 Gemini 标签页（复用 JARVIS 已有 Gemini DOM model provider，不重新实现 DOM 自动化），整理为"章节 → 段落概括 → 详细内容"三层提纲。
- **临时标签页清理**：如果 BiliMark 为本次生成流程新打开了 Gemini 标签页，流程结束后会自动关闭；复用的用户原有标签页保持打开。
- **可交互提纲树**：提纲以可折叠树形式渲染，点击节点跳转到对应时间。
- **生成中显示原始字幕**：AI 生成期间展示原始字幕列表（可点击跳转）+ loading 提示。

### 能力模块

**新增能力**

- `panel-injection`：B 站播放页弹幕列表上方的可折叠 BiliMark 面板，管理全部 UI 状态。
- `subtitle-fetch`：获取并解析当前视频的 B 站字幕轨道；检测无字幕情况。
- `ai-outline-generation`：通过 JARVIS DOM provider 驱动 Gemini 后台标签页，整理带时间锚点的字幕为章节/段落提纲，解析结构化数据。
- `outline-tree-view`：将三层提纲渲染为可折叠交互树，点击节点触发跳转。
- `video-seek`：响应提纲节点或字幕条点击，跳转 B 站播放器到指定时间。

**修改能力**

*（无，这是首个 change，无现有 spec。）*

### 影响

- **新增包**：`extension/`（MV3 content scripts、background SW、manifest）；共享领域类型。
- **外部依赖**：JARVIS Gemini DOM model provider（复用，不修改）。
- **所需权限**：`tabs`、`scripting`、`*.bilibili.com` 和 `gemini.google.com` 的 host permissions。
- **无后端**：所有逻辑在浏览器扩展内客户端运行。
