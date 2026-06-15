# video-seek Specification

## Purpose
TBD - created by archiving change init. Update Purpose after archive.
## Requirements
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

