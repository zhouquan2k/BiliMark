## ADDED Requirements

### Requirement: Panel injected on playback page
The extension SHALL inject a BiliMark panel above the danmaku list on every Bilibili video playback page (URLs matching `bilibili.com/video/*` and `bilibili.com/list/watchlater*`). The panel SHALL be injected within 2 seconds of the page becoming interactive.

#### Scenario: Panel appears on video page
- **WHEN** the user navigates to a Bilibili video playback page
- **THEN** a BiliMark panel is injected above the danmaku list

#### Scenario: Panel not injected on non-playback pages
- **WHEN** the user is on a Bilibili page that is not a video playback page
- **THEN** no BiliMark panel is injected

### Requirement: Panel defaults to collapsed state
The panel SHALL render in a collapsed state by default, showing only the title "BiliMark" and a collapse/expand arrow (▸). No subtitle or outline content SHALL be visible in the collapsed state.

#### Scenario: Default collapsed state
- **WHEN** the BiliMark panel is first injected
- **THEN** only the title "BiliMark" and arrow ▸ are visible; no body content is shown

### Requirement: Panel expands and collapses on title click
Clicking the panel title bar SHALL toggle the panel between collapsed and expanded states. The arrow icon SHALL update to ▾ when expanded and ▸ when collapsed.

#### Scenario: Expand panel
- **WHEN** the user clicks the collapsed panel title bar
- **THEN** the panel expands to show its body content and the arrow changes to ▾

#### Scenario: Collapse panel
- **WHEN** the user clicks the expanded panel title bar
- **THEN** the panel collapses and only the title row is visible; the arrow changes to ▸

### Requirement: Panel handles SPA navigation
When the user navigates to a different video without a full page reload, the extension SHALL reset the panel (back to collapsed state, clearing any previous outline) for the new video.

#### Scenario: Navigate to another video
- **WHEN** the user navigates from one Bilibili video to another via SPA routing
- **THEN** the BiliMark panel resets to its initial collapsed state for the new video

### Requirement: Panel displays no-subtitle state
When the current video has no available subtitle track, the panel body SHALL display a message indicating BiliMark is unavailable, and SHALL NOT trigger AI processing.

#### Scenario: No subtitle available
- **WHEN** the panel is expanded for a video with no subtitle track
- **THEN** the panel body shows "暂无字幕，BiliMark 不可用" and no AI request is made

### Requirement: Panel displays error state with retry
If outline generation fails, the panel body SHALL display an error message and a retry button.

#### Scenario: Generation error
- **WHEN** outline generation fails for any reason
- **THEN** the panel body shows an error message and a "重试" button

#### Scenario: Retry after error
- **WHEN** the user clicks the "重试" button
- **THEN** the outline generation process restarts from the beginning

---

## 中文版

## 新增需求

### 需求：在播放页注入面板
扩展 SHALL 在所有 B 站视频播放页（URL 匹配 `bilibili.com/video/*` 及 `bilibili.com/list/watchlater*`）的弹幕列表上方注入 BiliMark 面板。注入 SHALL 在页面可交互后 2 秒内完成。

#### 场景：面板出现在视频页
- **WHEN** 用户导航到 B 站视频播放页
- **THEN** BiliMark 面板注入到弹幕列表上方

#### 场景：非播放页不注入面板
- **WHEN** 用户在非视频播放页的 B 站页面
- **THEN** 不注入 BiliMark 面板

### 需求：面板默认折叠
面板 SHALL 默认以折叠态渲染，仅显示标题"BiliMark"和展开箭头（▸）。折叠态下不可见任何字幕或提纲内容。

#### 场景：默认折叠态
- **WHEN** BiliMark 面板首次注入
- **THEN** 仅显示标题"BiliMark"和箭头 ▸，不显示 body 内容

### 需求：点击标题切换展开/折叠
点击面板标题栏 SHALL 切换展开与折叠状态。展开时箭头变为 ▾，折叠时变为 ▸。

#### 场景：展开面板
- **WHEN** 用户点击已折叠的面板标题栏
- **THEN** 面板展开显示 body 内容，箭头变为 ▾

#### 场景：折叠面板
- **WHEN** 用户点击已展开的面板标题栏
- **THEN** 面板折叠，仅显示标题行，箭头变为 ▸

### 需求：处理 SPA 路由切换
用户在不刷新页面的情况下导航到另一视频时，扩展 SHALL 为新视频重置面板（回到折叠态，清除之前的提纲）。

#### 场景：切换到另一视频
- **WHEN** 用户通过 SPA 路由从一个 B 站视频导航到另一个
- **THEN** BiliMark 面板重置为新视频的初始折叠态

### 需求：显示无字幕状态
当前视频无可用字幕轨道时，面板 body SHALL 显示不可用提示，且 SHALL NOT 触发 AI 处理。

#### 场景：无字幕可用
- **WHEN** 无字幕轨道的视频面板被展开
- **THEN** 面板 body 显示"暂无字幕，BiliMark 不可用"，不发起 AI 请求

### 需求：显示错误状态并提供重试
提纲生成失败时，面板 body SHALL 显示错误信息和重试按钮。

#### 场景：生成错误
- **WHEN** 提纲生成因任何原因失败
- **THEN** 面板 body 显示错误信息和"重试"按钮

#### 场景：点击重试
- **WHEN** 用户点击"重试"按钮
- **THEN** 提纲生成流程从头重新开始
