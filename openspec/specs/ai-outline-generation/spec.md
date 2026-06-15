# ai-outline-generation Specification

## Purpose
TBD - created by archiving change init. Update Purpose after archive.
## Requirements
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

