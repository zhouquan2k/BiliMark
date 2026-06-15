## ADDED Requirements

### Requirement: Fetch subtitle track for current video
The extension SHALL fetch the subtitle track for the current video using Bilibili's subtitle API. The request SHALL use the `bvid` and `cid` of the current video. If multiple subtitle tracks exist, the extension SHALL prefer AI-generated subtitles, falling back to manual subtitles.

#### Scenario: Subtitle track fetched successfully
- **WHEN** the panel is expanded for a video with an available subtitle track
- **THEN** the subtitle track is fetched and parsed into a list of `SubtitleCue` items with `startMs` and `text` fields

#### Scenario: Multiple tracks — prefer AI subtitle
- **WHEN** the video has both an AI-generated subtitle and a manual subtitle track
- **THEN** the AI-generated subtitle track is selected

### Requirement: Detect missing subtitle
If no subtitle track is available for the current video, the extension SHALL notify the panel to display the no-subtitle state without making an AI request.

#### Scenario: No subtitle track available
- **WHEN** the Bilibili subtitle API returns no subtitle tracks for the current video
- **THEN** the panel transitions to the no-subtitle state

### Requirement: Parse subtitle cues with timestamps
Each subtitle cue SHALL be parsed into a `SubtitleCue` with `startMs` (start time in milliseconds) and `text` (subtitle text). The timestamp data is required for downstream video seek and prompt construction.

#### Scenario: Subtitle cues include start timestamps
- **WHEN** a subtitle track is successfully fetched
- **THEN** each cue in the resulting `SubtitleTrack` has a numeric `startMs` value and a non-empty `text` value

---

## 中文版

## 新增需求

### 需求：获取当前视频字幕轨道
扩展 SHALL 通过 B 站字幕 API 获取当前视频的字幕轨道，使用当前视频的 `bvid` 和 `cid`。存在多条字幕轨道时，SHALL 优先选择 AI 字幕，回退到人工字幕。

#### 场景：字幕轨道获取成功
- **WHEN** 有可用字幕轨道的视频面板被展开
- **THEN** 字幕轨道被获取并解析为含 `startMs` 和 `text` 字段的 `SubtitleCue` 列表

#### 场景：多轨道——优先 AI 字幕
- **WHEN** 视频同时拥有 AI 字幕和人工字幕轨道
- **THEN** 选择 AI 字幕轨道

### 需求：检测无字幕
当前视频无可用字幕轨道时，扩展 SHALL 通知面板进入无字幕状态，不发起 AI 请求。

#### 场景：无字幕轨道可用
- **WHEN** B 站字幕 API 对当前视频未返回字幕轨道
- **THEN** 面板进入无字幕状态

### 需求：解析含时间戳的字幕条
每条字幕 SHALL 被解析为含 `startMs`（毫秒）和 `text` 的 `SubtitleCue`。时间戳数据是下游视频跳转与 prompt 构建的必要字段。

#### 场景：字幕条包含起始时间戳
- **WHEN** 字幕轨道成功获取
- **THEN** `SubtitleTrack` 中每条 cue 均有数值型 `startMs` 和非空 `text`
