# panel-injection Specification

## Purpose
TBD - created by archiving change init. Update Purpose after archive.
## Requirements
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

