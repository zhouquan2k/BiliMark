## ADDED Requirements

### Requirement: Render three-level collapsible outline tree
The outline tree SHALL render chapter nodes as the top level, paragraph-summary nodes as the second level, and detail-text nodes as the third level. Chapter nodes SHALL be expandable/collapsible. All chapter nodes SHALL be collapsed by default when the outline first renders.

#### Scenario: Outline renders with chapters collapsed by default
- **WHEN** outline generation completes and the tree is rendered
- **THEN** all chapter nodes are collapsed and their paragraph children are hidden

### Requirement: Chapter node displays title and timestamp
Each chapter node SHALL display its title and its start timestamp in `[mm:ss]` format at the end of the row.

#### Scenario: Chapter node content
- **WHEN** the outline tree is rendered
- **THEN** each chapter node row shows: expand/collapse arrow, chapter title, and `[mm:ss]` timestamp

### Requirement: Paragraph summary node displays title and timestamp
Each paragraph-summary child node SHALL display its summary title and its start timestamp in `[mm:ss]` format at the end of the row.

#### Scenario: Paragraph node content
- **WHEN** a chapter node is expanded
- **THEN** each paragraph-summary child shows its title and `[mm:ss]` timestamp

### Requirement: Detail node displays detailed text and timestamp
Each detail node under a paragraph-summary SHALL display detailed text derived from the source subtitles and its start timestamp in `[mm:ss]` format.

#### Scenario: Detail node content
- **WHEN** a paragraph-summary node is expanded
- **THEN** each detail node shows its detailed text content and `[mm:ss]` timestamp

### Requirement: Arrow click toggles node expansion only
Clicking the expand/collapse arrow on a chapter node SHALL toggle that node's children visibility. It SHALL NOT trigger a video seek.

#### Scenario: Arrow click expands children
- **WHEN** the user clicks the ▸ arrow on a collapsed chapter node
- **THEN** the chapter's paragraph children become visible and the arrow changes to ▾

#### Scenario: Arrow click collapses children
- **WHEN** the user clicks the ▾ arrow on an expanded chapter node
- **THEN** the chapter's paragraph children are hidden and the arrow changes to ▸

#### Scenario: Arrow click does not seek video
- **WHEN** the user clicks only the arrow icon on any node
- **THEN** the video playback position does not change

---

## 中文版

## 新增需求

### 需求：渲染三层可折叠提纲树
提纲树 SHALL 以章节节点为顶层、段落概括节点为第二层、详细内容节点为第三层渲染。章节节点 SHALL 可展开/折叠。提纲首次渲染时所有章节节点 SHALL 默认收缩。

#### 场景：提纲默认收缩章节
- **WHEN** 提纲生成完成并渲染树
- **THEN** 所有章节节点默认收缩，段落子节点初始隐藏

### 需求：章节节点显示标题和时间戳
每个章节节点 SHALL 显示其标题，并在行末以 `[mm:ss]` 格式显示起始时间戳。

#### 场景：章节节点内容
- **WHEN** 提纲树渲染
- **THEN** 每个章节节点行显示：展开/折叠箭头、章节标题、`[mm:ss]` 时间戳

### 需求：段落概括节点显示标题和时间戳
每个段落概括子节点 SHALL 显示其概括标题，并在行末以 `[mm:ss]` 格式显示起始时间戳。

#### 场景：段落节点内容
- **WHEN** 章节节点展开
- **THEN** 每个段落概括子节点显示标题和 `[mm:ss]` 时间戳

### 需求：详细内容节点显示详细文本和时间戳
每个段落概括下的详细内容节点 SHALL 显示基于原字幕整理出的详细文本，并以 `[mm:ss]` 格式显示起始时间戳。

#### 场景：详细内容节点内容
- **WHEN** 段落概括节点展开
- **THEN** 每个详细内容节点显示详细文本和 `[mm:ss]` 时间戳

### 需求：点击箭头仅切换展开状态
点击章节节点的展开/折叠箭头 SHALL 切换该节点子节点的可见性，SHALL NOT 触发视频跳转。

#### 场景：点击箭头展开子节点
- **WHEN** 用户点击折叠章节节点上的 ▸ 箭头
- **THEN** 章节的段落子节点变为可见，箭头变为 ▾

#### 场景：点击箭头折叠子节点
- **WHEN** 用户点击展开章节节点上的 ▾ 箭头
- **THEN** 章节的段落子节点隐藏，箭头变为 ▸

#### 场景：点击箭头不触发视频跳转
- **WHEN** 用户仅点击任意节点上的箭头图标
- **THEN** 视频播放位置不变
