import { VideoPageDetector } from './VideoPageDetector';
import { PanelController } from './PanelController';
import { SubtitleService } from './SubtitleService';
import { OutlineGenerator } from './OutlineGenerator';
import { SubtitleListView } from './SubtitleListView';
import { OutlineTreeView } from './OutlineTreeView';
import { PlayerController } from './PlayerController';
import { BUILD_TAG } from '../buildTag';
import type { SubtitleTrack } from '../types/subtitle';

console.info(`%c[BiliMark] build ${BUILD_TAG} (bilibili)`, 'color:#00a1d6;font-weight:bold');

let detector: VideoPageDetector | null = null;
let player: PlayerController | null = null;
let panel: PanelController | null = null;
// 每次 startForVideo 自增的「世代号」。所有异步回调在落地渲染前都要核对自己捕获的
// 世代号是否仍是当前世代——SPA 切到新视频后，旧视频在途的 fetch/generate 结果就此作废，
// 避免把上一个视频的字幕渲染进新视频的面板（字幕串台的根因）。
let currentGeneration = 0;

function startForVideo() {
    if (!detector || !player) {
        console.warn('[BiliMark][bilibili] startForVideo skipped because bootstrap is incomplete');
        return;
    }

    const info = detector.detectVideoPage();
    console.info('[BiliMark][bilibili] detect video page', {
        href: location.href,
        info,
    });
    if (!info) {
        console.info('[BiliMark][bilibili] skip panel init because video metadata is unavailable', {
            href: location.href,
        });
        // 导航到非视频页/无法识别的页面时，移除上一个视频遗留的面板，
        // 避免它带着旧视频的字幕停留在页面上（陈旧面板 = 看似「别的视频字幕」）。
        // 同时自增世代号，作废上一个视频仍在途的 fetch/generate。
        currentGeneration++;
        panel?.reset();
        panel = null;
        return;
    }

    const myGeneration = ++currentGeneration;
    const isStale = () => myGeneration !== currentGeneration;

    panel?.reset();
    // 用局部变量持有本世代的面板，异步回调只渲染进 myPanel，
    // 不再引用可能已被下一个视频重新赋值的模块级 panel。
    const myPanel = new PanelController();
    panel = myPanel;

    const subtitle = new SubtitleService();
    const outlineGen = new OutlineGenerator();
    const subtitleView = new SubtitleListView();
    const outlineView = new OutlineTreeView();

    subtitleView.onCueClick((ms) => player!.seekTo(ms));
    outlineView.onNodeClick((ms) => player!.seekTo(ms));

    let cachedTrack: SubtitleTrack | null = null;
    let generating = false;

    async function runGeneration() {
        if (generating || isStale()) return;
        console.info('[BiliMark][bilibili] runGeneration start', {
            bvid: info!.bvid,
            page: info!.page,
            generation: myGeneration,
        });
        generating = true;
        myPanel.setState('loading');

        try {
            if (!cachedTrack) {
                console.info('[BiliMark][bilibili] fetch subtitle track');
                const track = await subtitle.fetchTrack(info!.bvid, info!.page);
                if (isStale()) {
                    console.info('[BiliMark][bilibili] discard stale subtitle track (navigated away)', {
                        staleGeneration: myGeneration,
                        currentGeneration,
                    });
                    return;
                }
                cachedTrack = track;
            }

            if (!cachedTrack) {
                console.info('[BiliMark][bilibili] no subtitle track available');
                myPanel.setState('noSubtitle');
                return;
            }

            console.info('[BiliMark][bilibili] subtitle track resolved', {
                cues: cachedTrack.cues.length,
                sample: cachedTrack.cues.slice(0, 5).map((cue) => ({
                    startMs: cue.startMs,
                    text: cue.text,
                })),
            });

            const subtitleEl = subtitleView.render(cachedTrack);
            const loadingWrapper = document.createElement('div');
            loadingWrapper.innerHTML = '<div style="padding:6px 12px;color:#888;font-size:12px;">正在通过 AI 整理字幕…</div>';
            loadingWrapper.appendChild(subtitleEl);
            myPanel.setBodyContent(loadingWrapper);

            const outline = await outlineGen.generate(cachedTrack);
            if (isStale()) {
                console.info('[BiliMark][bilibili] discard stale outline (navigated away)', {
                    staleGeneration: myGeneration,
                    currentGeneration,
                });
                return;
            }
            console.info('[BiliMark][bilibili] outline generated', {
                nodes: outline.nodes.length,
            });
            const treeEl = outlineView.render(outline);
            myPanel.setBodyContent(treeEl);
        } catch (e) {
            if (isStale()) return;
            console.error('[BiliMark][bilibili] runGeneration failed', e);
            myPanel.setState('error', { errorMsg: e instanceof Error ? e.message : '生成失败' });
        } finally {
            generating = false;
        }
    }

    myPanel.onExpand(() => {
        console.info('[BiliMark][bilibili] onExpand triggered');
        cachedTrack = null;
        runGeneration();
    });

    myPanel.onRegen(() => {
        console.info('[BiliMark][bilibili] onRegen triggered');
        cachedTrack = null;
        runGeneration();
    });

    // Retry from inject with backoff (danmaku container may not be in DOM yet)
    const tryInject = (attempts = 0) => {
        if (isStale()) return; // 已切到新视频，停止为旧面板重试注入
        const injected = myPanel.inject();
        console.info('[BiliMark][bilibili] panel inject attempt', {
            attempts,
            injected,
        });
        if (injected) return;
        if (attempts < 20) {
            setTimeout(() => tryInject(attempts + 1), 300);
            return;
        }
        console.warn('[BiliMark][bilibili] panel inject retries exhausted', {
            href: location.href,
        });
    };
    tryInject();
}

function bootstrapBilibiliContentScript(): void {
    console.info('[BiliMark][bilibili] bootstrap start', {
        href: location.href,
        readyState: document.readyState,
    });

    detector = new VideoPageDetector();
    console.info('[BiliMark][bilibili] detector created');

    player = new PlayerController();
    console.info('[BiliMark][bilibili] player controller created');

    detector.onRouteChange(() => {
        console.info('[BiliMark][bilibili] route change detected', {
            href: location.href,
        });
        startForVideo();
    });
    console.info('[BiliMark][bilibili] route listener registered');

    if (document.readyState === 'loading') {
        console.info('[BiliMark][bilibili] wait for DOMContentLoaded');
        document.addEventListener('DOMContentLoaded', () => {
            console.info('[BiliMark][bilibili] DOMContentLoaded fired');
            startForVideo();
        }, { once: true });
    } else {
        console.info('[BiliMark][bilibili] start immediately');
        startForVideo();
    }

    console.info('[BiliMark][bilibili] bootstrap complete');
}

try {
    bootstrapBilibiliContentScript();
} catch (error) {
    console.error('[BiliMark][bilibili] bootstrap failed', error);
    throw error;
}
