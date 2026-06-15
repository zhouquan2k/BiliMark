import type { Outline, OutlineNode } from '../types/outline';
import type { SubtitleCue, SubtitleTrack } from '../types/subtitle';

const BRACKETED_TS_RE = /\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]/;
const LEADING_BRACKETED_TS_RE = new RegExp(`^${BRACKETED_TS_RE.source}`);
const CHAPTER_RE = /^#{1,4}\s*(\[(?:(?:\d{1,2}):)?\d{1,2}:\d{2}\])?\s*(.+)$/;
const BULLET_RE = /^[-*]\s*(\[(?:(?:\d{1,2}):)?\d{1,2}:\d{2}\])?\s*(.*)$/;
const STRIP_PUNCTUATION_RE = /[\s\p{P}\p{S}]+/gu;

interface DetailDraft {
    text: string;
    explicitMs: number | null;
    startMs: number;
}

interface SummaryDraft {
    title: string;
    explicitMs: number | null;
    details: DetailDraft[];
}

interface ChapterDraft {
    title: string;
    explicitMs: number | null;
    summaries: SummaryDraft[];
}

export function formatOutlineTimestamp(ms: number): string {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    if (hours > 0) {
        return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    }

    return `${String(Math.floor(totalSeconds / 60)).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function parseOutlineTimestamp(token: string): number | null {
    const match = token.match(LEADING_BRACKETED_TS_RE);
    if (!match) return null;

    const hours = match[1] ? parseInt(match[1], 10) : 0;
    const minutes = parseInt(match[2], 10);
    const seconds = parseInt(match[3], 10);
    return ((hours * 60 + minutes) * 60 + seconds) * 1000;
}

export function buildOutlinePrompt(track: SubtitleTrack): string {
    const lines = track.cues
        .map((cue) => `[${formatOutlineTimestamp(cue.startMs)}] ${cue.text}`)
        .join('\n');

    return `请将以下带时间戳的字幕整理为三层结构的提纲（章节 → 段落简介 → 理顺后的原文），并严格按下面的 Markdown 格式输出：

## 章节标题
- 段落简介
    - [mm:ss] 理顺后的原文

格式与内容规则：
1. 章节用「## 章节标题」一行，标题是对该章节的简短总结。
2. 段落简介用「- 段落简介」一行（顶格，无缩进），用一句话概括这个段落讲了什么。
3. 理顺后的原文用「    - [mm:ss] 内容」一行（在段落简介下缩进 4 个空格）：
   - 必须以方括号时间戳 [mm:ss] 开头，时间戳直接复制该段对应字幕的起始时间（即下面字幕里那一段的第一个时间戳）。
   - 内容要忠实于原字幕，尽量沿用原词原序，只在明显不通顺处做最小必要整理，使其读起来通顺；不要概括、不要添加原文没有的信息或说话人标签（如“演讲者认为”只能出现在「段落简介」里，不能出现在「理顺后的原文」里）。
4. 每个段落简介下至少有一条「理顺后的原文」。每条「理顺后的原文」都必须带 [mm:ss]，不能遗漏。
5. 直接输出提纲，不要前言、后记或解释。

字幕内容：
${lines}`;
}

export function parseOutlineResponse(text: string, track: SubtitleTrack): Outline {
    const cues = track.cues;
    const chapters = parseStructure(text);

    const flatDetails: DetailDraft[] = [];
    for (const chapter of chapters) {
        for (const summary of chapter.summaries) {
            for (const detail of summary.details) flatDetails.push(detail);
        }
    }

    resolveDetailTimes(flatDetails, cues);

    const nodes: OutlineNode[] = chapters.map((chapter) => {
        const summaryNodes: OutlineNode[] = chapter.summaries.map((summary) => {
            const detailNodes: OutlineNode[] = summary.details.map((detail) => ({
                title: '',
                text: detail.text,
                startMs: detail.startMs,
                children: [],
            }));
            const summaryStartMs = detailNodes.length > 0
                ? detailNodes[0].startMs
                : alignTimestampOrZero(cues, summary.explicitMs);
            return {
                title: summary.title,
                text: '',
                startMs: summaryStartMs,
                children: detailNodes,
            };
        });

        const chapterStartMs = chapter.explicitMs !== null
            ? alignTimestampToCue(cues, chapter.explicitMs, 0)
            : (summaryNodes[0]?.startMs ?? cues[0]?.startMs ?? 0);

        return {
            title: chapter.title,
            text: '',
            startMs: chapterStartMs,
            children: summaryNodes,
        };
    });

    return { nodes };
}

/**
 * 按每行的缩进把 Markdown 提纲解析成三层草稿：
 * - `## 标题`            → 章节
 * - 顶格 `- ...`          → 段落简介（缩进 <= 章节内首个 bullet 的基准缩进）
 * - 缩进更深的 `- ...`    → 理顺后的原文（缩进 > 基准）
 * 注意：必须在 trim 之前读缩进，否则无法区分简介与原文。
 */
function parseStructure(text: string): ChapterDraft[] {
    const chapters: ChapterDraft[] = [];
    let currentChapter: ChapterDraft | null = null;
    let currentSummary: SummaryDraft | null = null;
    let baselineIndent: number | null = null;

    for (const rawLine of text.split('\n')) {
        const trimmed = rawLine.trim();
        if (!trimmed) continue;

        const chapterMatch = trimmed.match(CHAPTER_RE);
        if (chapterMatch && !trimmed.startsWith('-') && !trimmed.startsWith('*')) {
            currentChapter = {
                title: (chapterMatch[2] ?? '').trim(),
                explicitMs: chapterMatch[1] ? parseOutlineTimestamp(chapterMatch[1]) : null,
                summaries: [],
            };
            chapters.push(currentChapter);
            currentSummary = null;
            baselineIndent = null;
            continue;
        }

        const bulletMatch = trimmed.match(BULLET_RE);
        if (!bulletMatch) continue;

        const content = (bulletMatch[2] ?? '').trim();
        if (!content) continue;
        const explicitMs = bulletMatch[1] ? parseOutlineTimestamp(bulletMatch[1]) : null;
        const indent = getLeadingIndent(rawLine);

        if (!currentChapter) {
            currentChapter = { title: '未命名章节', explicitMs: null, summaries: [] };
            chapters.push(currentChapter);
        }

        const isDetail = currentSummary !== null && baselineIndent !== null && indent > baselineIndent;
        if (isDetail) {
            currentSummary!.details.push({ text: content, explicitMs, startMs: -1 });
            continue;
        }

        if (baselineIndent === null) baselineIndent = indent;
        currentSummary = { title: content, explicitMs, details: [] };
        currentChapter.summaries.push(currentSummary);
    }

    return chapters;
}

function getLeadingIndent(line: string): number {
    let indent = 0;
    for (const ch of line) {
        if (ch === ' ') indent += 1;
        else if (ch === '\t') indent += 4;
        else break;
    }
    return indent;
}

/**
 * 解析每条「理顺后的原文」的起始时间，保证全局单调不塌缩：
 * 1) 高置信锚点：显式 [mm:ss] 或与某条 cue 文本强匹配（前向、不过冲）；
 * 2) 未命中的留空，最后在相邻锚点之间按比例插值，绝不钉死在同一条 cue。
 */
function resolveDetailTimes(details: DetailDraft[], cues: SubtitleCue[]): void {
    if (details.length === 0) return;
    if (cues.length === 0) {
        for (const detail of details) detail.startMs = 0;
        return;
    }

    const resolved: Array<number | null> = new Array(details.length).fill(null);
    let searchFrom = 0;

    for (let i = 0; i < details.length; i++) {
        const detail = details[i];

        const matchedIndex = findCueIndexByText(detail.text, cues, searchFrom);
        if (matchedIndex !== null) {
            resolved[i] = cues[matchedIndex].startMs;
            searchFrom = matchedIndex + 1;
            continue;
        }

        if (detail.explicitMs !== null) {
            const alignedIndex = alignTimestampToCueIndex(cues, detail.explicitMs, searchFrom);
            resolved[i] = cues[alignedIndex].startMs;
            searchFrom = alignedIndex + 1;
            continue;
        }

        // 留空，待插值。
    }

    interpolateMissing(resolved, cues);

    for (let i = 0; i < details.length; i++) {
        details[i].startMs = resolved[i] ?? cues[0].startMs;
    }
}

/**
 * 在已确定的锚点之间填补 null：
 * - 头部 null：用第一个锚点（或首条 cue）；
 * - 中间 null：在前后锚点时间之间线性插值；
 * - 尾部 null：从最后一个锚点向末尾按剩余 cue 均匀铺开。
 * 最后强制非递减。
 */
function interpolateMissing(resolved: Array<number | null>, cues: SubtitleCue[]): void {
    const n = resolved.length;
    const firstKnown = resolved.findIndex((v) => v !== null);
    if (firstKnown === -1) {
        // 完全没有锚点：沿 cue 时间均匀铺开。
        for (let i = 0; i < n; i++) {
            const cue = cues[Math.min(Math.floor((i * cues.length) / n), cues.length - 1)];
            resolved[i] = cue.startMs;
        }
    } else {
        for (let i = 0; i < firstKnown; i++) resolved[i] = cues[0].startMs;

        let prev = firstKnown;
        for (let i = firstKnown + 1; i < n; i++) {
            if (resolved[i] === null) continue;
            const gap = i - prev;
            if (gap > 1) {
                const startV = resolved[prev] as number;
                const endV = resolved[i] as number;
                for (let k = prev + 1; k < i; k++) {
                    resolved[k] = Math.round(startV + ((endV - startV) * (k - prev)) / gap);
                }
            }
            prev = i;
        }

        // 尾部 null：在最后锚点时间与末条 cue 时间之间均匀铺开。
        if (prev < n - 1) {
            const startV = resolved[prev] as number;
            const endV = cues[cues.length - 1].startMs;
            const gap = n - prev;
            for (let k = prev + 1; k < n; k++) {
                resolved[k] = Math.round(startV + (Math.max(0, endV - startV) * (k - prev)) / gap);
            }
        }
    }

    // 强制非递减，杜绝任何回退/塌缩造成的视觉错乱。
    for (let i = 1; i < n; i++) {
        if ((resolved[i] as number) < (resolved[i - 1] as number)) {
            resolved[i] = resolved[i - 1];
        }
    }
}

/**
 * 在 cues[fromIndex..] 中找到第一条「文本是节点文本实质子串」的 cue。
 * 节点文本是「理顺后的原文」，是若干条 cue 的拼接/微整理，故用「节点包含 cue」做强匹配；
 * 不再使用易过冲的短锚点匹配。
 */
function findCueIndexByText(nodeText: string, cues: SubtitleCue[], fromIndex: number): number | null {
    const normNode = normalizeComparableText(nodeText);
    if (normNode.length < 4) return null;

    for (let i = Math.max(0, fromIndex); i < cues.length; i++) {
        const normCue = normalizeComparableText(cues[i].text);
        if (normCue.length < 4) continue;

        if (normNode.includes(normCue)) return i;
        if (normCue.includes(normNode) && normNode.length >= 8) return i;
    }

    return null;
}

function normalizeComparableText(text: string): string {
    return text
        .replace(LEADING_BRACKETED_TS_RE, '')
        .toLowerCase()
        .replace(STRIP_PUNCTUATION_RE, '');
}

function alignTimestampOrZero(cues: SubtitleCue[], explicitMs: number | null): number {
    if (explicitMs === null) return cues[0]?.startMs ?? 0;
    return alignTimestampToCue(cues, explicitMs, 0);
}

function alignTimestampToCue(cues: SubtitleCue[], timestampMs: number, fromIndex: number): number {
    if (cues.length === 0) return timestampMs;
    return cues[alignTimestampToCueIndex(cues, timestampMs, fromIndex)].startMs;
}

function alignTimestampToCueIndex(cues: SubtitleCue[], timestampMs: number, fromIndex: number): number {
    const start = Math.min(Math.max(0, fromIndex), cues.length - 1);
    let bestIndex = start;
    let bestDistance = Math.abs(cues[start].startMs - timestampMs);

    for (let i = start; i < cues.length; i++) {
        const distance = Math.abs(cues[i].startMs - timestampMs);
        if (distance < bestDistance) {
            bestIndex = i;
            bestDistance = distance;
        }
    }

    return bestIndex;
}
