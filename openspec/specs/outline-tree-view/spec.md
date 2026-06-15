# outline-tree-view Specification

## Purpose
TBD - created by archiving change init. Update Purpose after archive.
## Requirements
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

