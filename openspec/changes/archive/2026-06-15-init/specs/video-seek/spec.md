## ADDED Requirements

### Requirement: Seek video on outline node text click
Clicking the text area of any outline node (chapter title or paragraph text, not the arrow) SHALL seek the Bilibili video player to the `startMs` of that node.

#### Scenario: Click chapter node text seeks to chapter start
- **WHEN** the user clicks the text of a chapter node
- **THEN** the video player seeks to the chapter's `startMs`

#### Scenario: Click paragraph node text seeks to paragraph start
- **WHEN** the user clicks the text of a paragraph node
- **THEN** the video player seeks to the paragraph's `startMs`

### Requirement: Seek video on raw subtitle cue click
During the loading state, clicking any raw subtitle cue in the subtitle list SHALL seek the video to that cue's `startMs`.

#### Scenario: Click subtitle cue during loading
- **WHEN** AI generation is in progress and the user clicks a subtitle cue in the raw subtitle list
- **THEN** the video player seeks to that cue's `startMs`

### Requirement: Seek is applied to the active Bilibili video element
The seek SHALL be applied to the `<video>` element on the Bilibili playback page by setting `currentTime` (in seconds). The video SHALL continue playing from the new position (or remain paused if already paused).

#### Scenario: Seek updates video current time
- **WHEN** a seek is triggered with a given `startMs`
- **THEN** the Bilibili `<video>` element's `currentTime` is set to `startMs / 1000`

---

## 中文版

## 新增需求

### 需求：点击提纲节点文本跳转视频
点击任意提纲节点的文本区域（章节标题或段落文本，不包括箭头）SHALL 使 B 站播放器跳转到该节点的 `startMs`。

#### 场景：点击章节节点文本跳转到章节开始
- **WHEN** 用户点击章节节点文本
- **THEN** 播放器跳转到该章节的 `startMs`

#### 场景：点击段落节点文本跳转到段落开始
- **WHEN** 用户点击段落节点文本
- **THEN** 播放器跳转到该段落的 `startMs`

### 需求：点击原始字幕条跳转视频
加载状态下，点击字幕列表中的任意原始字幕条 SHALL 使视频跳转到该字幕条的 `startMs`。

#### 场景：生成中点击字幕条
- **WHEN** AI 生成进行中，用户点击原始字幕列表中的字幕条
- **THEN** 播放器跳转到该字幕条的 `startMs`

### 需求：跳转作用于当前 B 站视频元素
跳转 SHALL 通过设置 `currentTime`（单位：秒）作用于 B 站播放页的 `<video>` 元素。视频 SHALL 从新位置继续播放（若已暂停则保持暂停）。

#### 场景：跳转更新视频当前时间
- **WHEN** 以给定 `startMs` 触发跳转
- **THEN** B 站 `<video>` 元素的 `currentTime` 被设置为 `startMs / 1000`
