export interface VideoInfo {
    bvid: string;
    /** 分P页码（URL `?p=` 参数，1 起；单P视频为 1）。cid 不在此解析——它会被 SubtitleService 按 bvid+page 经官方 view API 权威解析。 */
    page: number;
}

type RouteChangeCallback = (info: VideoInfo | null) => void;

const LOCATION_POLL_MS = 500;

export class VideoPageDetector {
    private listeners: RouteChangeCallback[] = [];
    private currentInfo: VideoInfo | null = null;
    private lastHref = location.href;

    constructor() {
        try {
            this.patchHistoryMethods();
        } catch (error) {
            console.warn('[BiliMark][bilibili][VideoPageDetector] failed to patch history methods', error);
        }
        window.addEventListener('popstate', () => this.handleRouteChange());

        // 关键：content script 跑在 isolated world，patchHistoryMethods patch 的是 isolated
        // world 的 history.pushState，而 Bilibili 的 SPA 路由在 main world 调用 pushState——
        // 两个世界的 history 包装互不影响，所以 patch 拦不到页面自身的导航，切视频/切分P
        // 收不到任何路由事件（旧版「字幕加载到别的视频」的真因：根本没重新检测）。
        // 用轮询 location.href 作为可靠的跨世界兜底，确保 SPA 导航一定被捕获。
        this.startLocationPolling();
    }

    private startLocationPolling() {
        setInterval(() => {
            if (location.href !== this.lastHref) {
                this.lastHref = location.href;
                this.handleRouteChange();
            }
        }, LOCATION_POLL_MS);
    }

    private patchHistoryMethods() {
        if (typeof history === 'undefined') {
            console.warn('[BiliMark][bilibili][VideoPageDetector] history is unavailable');
            return;
        }

        const pushState = history.pushState;
        const replaceState = history.replaceState;
        if (typeof pushState !== 'function' || typeof replaceState !== 'function') {
            console.warn('[BiliMark][bilibili][VideoPageDetector] history methods are unavailable', {
                pushStateType: typeof pushState,
                replaceStateType: typeof replaceState,
            });
            return;
        }

        const original = {
            pushState: pushState.bind(history),
            replaceState: replaceState.bind(history),
        };

        history.pushState = (...args) => {
            original.pushState(...args);
            this.handleRouteChange();
        };
        history.replaceState = (...args) => {
            original.replaceState(...args);
            this.handleRouteChange();
        };
    }

    private handleRouteChange() {
        const info = this.detectVideoPage();
        if (JSON.stringify(info) !== JSON.stringify(this.currentInfo)) {
            this.currentInfo = info;
            this.listeners.forEach((cb) => cb(info));
        }
    }

    detectVideoPage(): VideoInfo | null {
        const { pathname } = location;
        const videoMatch = pathname.match(/\/video\/(BV\w+)/i);
        const watchlaterMatch = pathname.match(/\/list\/watchlater/);

        if (!videoMatch && !watchlaterMatch) return null;

        // bvid 从 URL 取（SPA 切换时 location 永远是最新的，可靠）；__INITIAL_STATE__ 仅作兜底。
        const bvid = videoMatch?.[1] ?? this.getBvidFromUrl() ?? this.getBvidFromState();
        if (!bvid) return null;

        // 身份里带上分P页码，这样「同一 bvid 切不同分P」也能被识别为路由变化、触发重新生成。
        const page = this.getPageFromUrl();
        return { bvid, page };
    }

    private getBvidFromUrl(): string | null {
        try {
            const bvid = new URL(location.href).searchParams.get('bvid');
            return bvid && /^BV\w+$/i.test(bvid) ? bvid : null;
        } catch {
            return null;
        }
    }

    private getBvidFromState(): string | null {
        try {
            const state = (window as unknown as Record<string, unknown>).__INITIAL_STATE__ as Record<string, unknown> | undefined;
            return (state?.['bvid'] as string) ?? (state?.['videoData'] as Record<string, unknown>)?.['bvid'] as string ?? null;
        } catch {
            return null;
        }
    }

    private getPageFromUrl(): number {
        try {
            const raw = new URL(location.href).searchParams.get('p');
            const n = raw ? parseInt(raw, 10) : NaN;
            return Number.isFinite(n) && n > 0 ? n : 1;
        } catch {
            return 1;
        }
    }

    onRouteChange(cb: RouteChangeCallback) {
        this.listeners.push(cb);
    }
}
