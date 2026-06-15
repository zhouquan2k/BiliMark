import type { SubtitleCue, SubtitleTrack } from '../types/subtitle';
import { wbiSign } from './wbi';

interface BiliViewResponse {
    code: number;
    data?: {
        aid?: number;
        bvid?: string;
        cid?: number;
        owner?: {
            mid?: number;
        };
        pages?: Array<{
            cid: number;
            page: number;
            part: string;
        }>;
    };
}

export class SubtitleService {
    async fetchTrack(bvid: string, page: number): Promise<SubtitleTrack | null> {
        console.info('[BiliMark][bilibili][SubtitleService] fetch track start', {
            bvid,
            page,
        });

        // 权威解析：cid 一律由 bvid + 分P页码经官方 view API 得到，绝不信任可能陈旧的
        // __INITIAL_STATE__ cid（陈旧 cid 是「加载到其他视频/其他分P字幕」的根因）。
        const effectiveCid = await this.resolveCidByPage(bvid, page);
        if (effectiveCid === null) {
            // 无法可靠解析 cid（view API 失败等）：宁可报「无字幕」让用户重试，
            // 也不要拿一个不确定的 cid 去取、显示成别的视频的字幕。
            console.warn('[BiliMark][bilibili][SubtitleService] cannot resolve cid for bvid+page, abort to avoid mismatch', {
                bvid,
                page,
            });
            return null;
        }
        console.info('[BiliMark][bilibili][SubtitleService] resolved video info', {
            bvid,
            page,
            effectiveCid,
        });

        // 唯一字幕源：AI 总结接口 conclusion/get（在本世界做 WBI 签名，权威且稳定）。
        // 不再回退 player/v2:它是**未签名**端点,对某些视频会返回「随机 / 别的视频」的 ai 字幕
        // (同一 bvid+cid 连续两次请求拿到完全不同的字幕,实测验证)——拿到错的字幕比没有字幕更糟,
        // 故 conclusion 拿不到时直接报「无字幕」,绝不退回 player/v2。
        const aiTrack = await this.fetchTrackFromAiAssistant(bvid, effectiveCid);
        if (aiTrack && aiTrack.cues.length > 0) {
            return aiTrack;
        }

        console.info('[BiliMark][bilibili][SubtitleService] conclusion subtitle unavailable; reporting no subtitle (no unreliable player/v2 fallback)');
        return null;
    }

    /**
     * 按 bvid + 分P页码经官方 view API 解析出权威 cid。
     * - 优先取 pages 中 page 匹配项的 cid（多P视频按页码精确定位）；
     * - 回退 data.cid（单P视频）/ pages[0]（兜底）；
     * - view API 失败返回 null（调用方据此放弃，避免拿陈旧 cid 误取别的视频字幕）。
     */
    private async resolveCidByPage(bvid: string, page: number): Promise<number | null> {
        const viewInfo = await this.fetchViewInfo(bvid);
        if (!viewInfo?.data) return null;

        const pages = (viewInfo.data.pages ?? []);
        const byPage = pages.find((pg) => pg.page === page)?.cid;
        if (typeof byPage === 'number') return byPage;
        if (typeof viewInfo.data.cid === 'number') return viewInfo.data.cid;
        return pages[0]?.cid ?? null;
    }

    private async fetchViewInfo(bvid: string): Promise<BiliViewResponse | null> {
        try {
            const res = await fetch(
                `https://api.bilibili.com/x/web-interface/view?bvid=${encodeURIComponent(bvid)}`,
                { credentials: 'include' }
            );
            if (!res.ok) {
                console.warn('[BiliMark][bilibili][SubtitleService] view info request failed', {
                    status: res.status,
                    bvid,
                });
                return null;
            }
            return (await res.json()) as BiliViewResponse;
        } catch {
            return null;
        }
    }

    private async fetchTrackFromAiAssistant(bvid: string, cid: number): Promise<SubtitleTrack | null> {
        return this.fetchTrackFromAiAssistantApi(bvid, cid);
    }

    private async fetchTrackFromAiAssistantApi(bvid: string, cid: number): Promise<SubtitleTrack | null> {
        const payload = await this.fetchAiAssistantConclusionPayload(bvid, cid);
        if (!payload) {
            console.info('[BiliMark][bilibili][SubtitleService] AI assistant API payload unavailable');
            return null;
        }

        const cues = this.extractSubtitleCuesFromAiConclusion(payload);
        if (!cues || cues.length === 0) {
            console.info('[BiliMark][bilibili][SubtitleService] AI assistant API payload contained no subtitle cues');
            return null;
        }

        console.info('[BiliMark][bilibili][SubtitleService] using ai-assistant api subtitle source', {
            cues: cues.length,
            sample: cues.slice(0, 5).map((cue) => ({
                startMs: cue.startMs,
                text: cue.text,
            })),
        });
        return { cues };
    }

    private async fetchAiAssistantConclusionPayload(bvid: string, cid: number): Promise<unknown | null> {
        // cid 已是 fetchTrack 里按 bvid+page 权威解析过的，这里只为拿 up_mid 再读一次 view。
        const viewInfo = await this.fetchViewInfo(bvid);
        const upid = viewInfo?.data?.owner?.mid ?? null;
        if (typeof upid !== 'number' || upid <= 0) {
            console.warn('[BiliMark][bilibili][SubtitleService] AI assistant API missing upid', {
                bvid,
                cid,
                upid,
            });
            return null;
        }

        // 直接在本世界做 WBI 签名 + fetch conclusion/get（替代旧的 inline <script>+Unios+CustomEvent
        // 跨世界回传——后者在扩展里会超时失败，回退到不稳定的 player/v2，是字幕串台的真因）。
        const query = await wbiSign({ bvid, cid, up_mid: upid });
        if (!query) {
            console.warn('[BiliMark][bilibili][SubtitleService] WBI sign failed (nav unavailable)', { bvid, cid, upid });
            return null;
        }

        try {
            const res = await fetch(
                `https://api.bilibili.com/x/web-interface/view/conclusion/get?${query}`,
                { credentials: 'include' }
            );
            if (!res.ok) {
                console.warn('[BiliMark][bilibili][SubtitleService] conclusion/get request failed', { status: res.status, bvid, cid });
                return null;
            }
            const json = await res.json() as { code?: number };
            if (json?.code !== 0) {
                console.warn('[BiliMark][bilibili][SubtitleService] conclusion/get non-zero code', { code: json?.code, bvid, cid });
                return null;
            }
            console.info('[BiliMark][bilibili][SubtitleService] conclusion/get payload received', { bvid, cid, upid });
            return json;
        } catch (error) {
            console.warn('[BiliMark][bilibili][SubtitleService] conclusion/get fetch error', { bvid, cid, error: String(error) });
            return null;
        }
    }

    private extractSubtitleCuesFromAiConclusion(data: unknown): SubtitleCue[] | null {
        if (!data || typeof data !== 'object') return null;

        const record = data as Record<string, unknown>;
        const payload = typeof record.data === 'object' && record.data
            ? record.data as Record<string, unknown>
            : record;
        const modelResult = typeof payload.model_result === 'object' && payload.model_result
            ? payload.model_result as Record<string, unknown>
            : null;
        const subtitleGroups = Array.isArray(modelResult?.subtitle)
            ? modelResult.subtitle
            : null;

        if (!subtitleGroups) return null;

        const cues = subtitleGroups.flatMap((group) => {
            if (!group || typeof group !== 'object') return [];
            const parts = Array.isArray((group as Record<string, unknown>).part_subtitle)
                ? (group as Record<string, unknown>).part_subtitle as unknown[]
                : [];

            return parts.flatMap((part) => {
                if (!part || typeof part !== 'object') return [];
                const startTimestamp = (part as Record<string, unknown>).start_timestamp;
                const content = (part as Record<string, unknown>).content;
                if (typeof startTimestamp !== 'number' || typeof content !== 'string' || !content.trim()) return [];
                return [{
                    startMs: Math.round(startTimestamp * 1000),
                    text: content.trim(),
                }];
            });
        });

        return cues.length > 0 ? cues : null;
    }
}
