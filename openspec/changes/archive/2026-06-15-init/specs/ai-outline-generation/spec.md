## ADDED Requirements

### Requirement: Trigger AI generation on panel expand
When the panel is expanded for a video with an available subtitle track, the extension SHALL automatically begin AI outline generation without requiring additional user action.

#### Scenario: Auto-trigger on first expand
- **WHEN** the user expands the BiliMark panel for a video that has a subtitle track
- **THEN** outline generation starts automatically

### Requirement: Display raw subtitles while generating
During AI generation, the panel body SHALL display the raw subtitle cues as a flat, scrollable list with timestamps, and a loading indicator with the text "正在通过 AI 整理字幕…" at the top.

#### Scenario: Loading state shows raw subtitles
- **WHEN** AI outline generation is in progress
- **THEN** the panel body shows a loading indicator and the raw subtitle list simultaneously

### Requirement: Open or reuse Gemini background tab
The background service worker SHALL open a Gemini tab (`gemini.google.com`) as a background tab if none is currently open. If a Gemini tab already exists, it SHALL be reused. The tab SHALL NOT steal focus from the user's active tab.

#### Scenario: No Gemini tab open — open one
- **WHEN** AI generation is triggered and no Gemini tab exists
- **THEN** a new Gemini background tab is opened (`active: false`)

#### Scenario: Gemini tab already open — reuse it
- **WHEN** AI generation is triggered and a Gemini tab is already open
- **THEN** the existing Gemini tab is reused without opening a new one

### Requirement: Auto-close extension-opened Gemini tab after use
If the background service worker opened a Gemini tab for the current generation run, it SHALL close that tab after the prompt completes or fails. If the generation run reused a Gemini tab that already existed before the run, it SHALL leave that tab open.

#### Scenario: Close extension-opened Gemini tab after success
- **WHEN** AI generation completes successfully using a Gemini tab opened by the extension
- **THEN** that Gemini tab is closed automatically

#### Scenario: Close extension-opened Gemini tab after failure
- **WHEN** AI generation fails after opening a Gemini tab for the run
- **THEN** that Gemini tab is closed automatically

#### Scenario: Keep reused Gemini tab open
- **WHEN** AI generation reused a Gemini tab that existed before the run
- **THEN** that Gemini tab remains open after the run finishes

### Requirement: Wait for Gemini tab readiness before sending prompt
The background service worker SHALL wait for the Gemini content script to signal readiness (input box available) before injecting the prompt. The system SHALL NOT inject the prompt into a tab that has not signaled readiness.

#### Scenario: Prompt sent only after ready signal
- **WHEN** the Gemini tab is newly opened
- **THEN** the prompt is not injected until the Gemini content script sends a ready signal

### Requirement: Prompt includes timestamped subtitles and three-level fidelity rules
The prompt sent to Gemini SHALL include all subtitle cues with `[mm:ss]` timestamp prefixes. The prompt SHALL instruct Gemini to organize the content into chapters, paragraph summaries, and detail text, and to prefix each chapter/summary/detail node with its start timestamp in `[mm:ss]` format. Chapter titles and paragraph-summary titles MAY be concise summaries, but detail text SHALL stay as close to the original subtitle wording as possible, with only minimal smoothing for clearly broken phrasing. The prompt SHALL explicitly forbid adding unsupported speaker labels or summary-style subjects such as "the speaker says" when they do not exist in the source subtitles.

#### Scenario: Prompt contains timestamped cues
- **WHEN** the prompt is constructed from a subtitle track
- **THEN** each subtitle cue appears in the prompt as `[mm:ss] <text>`

### Requirement: Parse Gemini response into three-level outline with subtitle-grounded timestamps
The extension SHALL parse Gemini's response into an `Outline` consisting of chapter nodes, each with child paragraph-summary nodes, each of which contains detail-text nodes. Each node SHALL have a `title` or `text`. The extension SHALL use the `[mm:ss]` timestamp in the response as a hint, but SHALL reconcile each node's final `startMs` against the source subtitle cues when the response timestamp is missing, approximate, or obviously drifted.

#### Scenario: Response parsed into chapter-summary-detail tree
- **WHEN** Gemini returns a valid formatted response
- **THEN** the outline contains at least one chapter node, each chapter has at least one paragraph-summary child, each paragraph-summary has at least one detail child, and every node has a non-zero `startMs`

### Requirement: Replace raw subtitles with outline on completion
When generation completes successfully, the raw subtitle list SHALL be replaced with the rendered outline tree.

#### Scenario: Outline replaces subtitle list
- **WHEN** AI generation completes successfully
- **THEN** the raw subtitle list is replaced by the collapsible outline tree

---

## 中文版

## 新增需求

### 需求：展开面板即触发 AI 生成
当有字幕轨道的视频面板被展开时，扩展 SHALL 自动开始 AI 提纲生成，无需额外用户操作。

#### 场景：首次展开自动触发
- **WHEN** 用户展开有字幕轨道视频的 BiliMark 面板
- **THEN** 提纲生成自动开始

### 需求：生成中显示原始字幕
AI 生成期间，面板 body SHALL 在顶部显示 loading 指示器（文案"正在通过 AI 整理字幕…"），下方显示原始字幕条平铺的可滚动列表（带时间戳）。

#### 场景：加载态同时显示原始字幕
- **WHEN** AI 提纲生成进行中
- **THEN** 面板 body 同时显示 loading 指示器和原始字幕列表

### 需求：打开或复用 Gemini 后台标签页
Background SW SHALL 在无 Gemini 标签页时打开一个后台标签页（`gemini.google.com`，`active: false`）；已有 Gemini 标签页时 SHALL 复用，不抢占用户当前标签页的焦点。

#### 场景：无 Gemini 标签页——打开一个
- **WHEN** AI 生成触发且不存在 Gemini 标签页
- **THEN** 打开一个新的 Gemini 后台标签页（`active: false`）

#### 场景：已有 Gemini 标签页——复用
- **WHEN** AI 生成触发且已存在 Gemini 标签页
- **THEN** 复用现有标签页，不新开

### 需求：自动关闭扩展新开的 Gemini 标签页
如果本次生成流程中的 Gemini 标签页是由 Background SW 新打开的，流程成功或失败后 SHALL 自动关闭该标签页；如果复用的是流程开始前就已存在的 Gemini 标签页，则 SHALL 保持其打开，不得误关用户原有标签页。

#### 场景：成功后关闭扩展新开的 Gemini 标签页
- **WHEN** AI 生成功能使用了扩展新打开的 Gemini 标签页并成功完成
- **THEN** 该 Gemini 标签页会在流程结束后自动关闭

#### 场景：失败后关闭扩展新开的 Gemini 标签页
- **WHEN** AI 生成功能在本次流程中打开了 Gemini 标签页但随后失败
- **THEN** 该 Gemini 标签页会在流程结束后自动关闭

#### 场景：复用已有 Gemini 标签页时保持打开
- **WHEN** AI 生成功能复用了流程开始前已存在的 Gemini 标签页
- **THEN** 流程结束后该 Gemini 标签页保持打开

### 需求：等待 Gemini 标签页就绪后再发送 prompt
Background SW SHALL 等待 Gemini content script 发出就绪信号（输入框可用）后再注入 prompt，SHALL NOT 向未就绪的标签页注入 prompt。

#### 场景：仅在就绪信号后发送 prompt
- **WHEN** Gemini 标签页刚刚打开
- **THEN** 在 Gemini content script 发出就绪信号之前不注入 prompt

### 需求：Prompt 包含带时间戳的字幕与三层忠实原文规则
发送给 Gemini 的 prompt SHALL 包含所有字幕条（格式 `[mm:ss] <文本>`），并指示 Gemini 以"章节 → 段落概括 → 详细内容"组织内容，每个章节/概括/详细内容节点前带 `[mm:ss]` 时间戳。章节标题和段落概括可以做简短总结，但详细内容 SHALL 尽量忠实于原字幕，只在明显不通顺处做最小必要整理，并明确禁止添加原文没有的说话人标签或“演讲者认为”这类概括性主语。

#### 场景：Prompt 含带时间戳的字幕条
- **WHEN** 从字幕轨道构建 prompt
- **THEN** 每条字幕以 `[mm:ss] <文本>` 格式出现在 prompt 中

### 需求：将 Gemini 响应解析为带字幕校时的三层提纲
扩展 SHALL 将 Gemini 响应解析为 `Outline`，包含章节节点，每个章节含段落概括子节点，每个段落概括再含详细内容子节点。每个节点 SHALL 有 `title`/`text`。节点的最终 `startMs` SHALL 以响应中的 `[mm:ss]` 时间戳为线索，并在缺失、近似或明显漂移时用原始字幕条进行校正。

#### 场景：响应解析为章节-概括-详细内容树
- **WHEN** Gemini 返回有效格式的响应
- **THEN** 提纲包含至少一个章节节点，每章节至少一个段落概括子节点，每个段落概括至少一个详细内容子节点，每个节点有非零 `startMs`

### 需求：生成完成后用提纲替换原始字幕
生成成功后，原始字幕列表 SHALL 被渲染的提纲树替换。

#### 场景：提纲替换字幕列表
- **WHEN** AI 生成成功完成
- **THEN** 原始字幕列表被可折叠提纲树替换
