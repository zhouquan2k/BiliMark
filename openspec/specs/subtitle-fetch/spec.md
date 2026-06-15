# subtitle-fetch Specification

## Purpose
TBD - created by archiving change init. Update Purpose after archive.
## Requirements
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

