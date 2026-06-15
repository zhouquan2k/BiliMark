import type { Outline } from '../types/outline';
import type { SubtitleTrack } from '../types/subtitle';

export type PanelState = 'collapsed' | 'loading' | 'outline' | 'noSubtitle' | 'error';

const PANEL_ID = 'bilimark-panel';
const STYLE_ID = 'bilimark-style';

const CSS = `
#bilimark-panel {
    box-sizing: border-box;
    border: 1px solid #e3e5e7;
    border-radius: 6px;
    background: #f6f7f8;
    pointer-events: auto;
    font-size: 13px;
    color: #18191c;
    font-family: inherit;
    overflow: hidden;
}
/* 悬浮模式（视频页 /video/*）：挂在 document.body 上，position:fixed，由 reposition()
   写入 left/top/width 对齐弹幕盒。绝不放进右栏 DOM——整片右栏(含 .right-container)都被
   @bilibili/jinkela-core reconcile，早注入会顶错其下标导致整页崩+面板被删。 */
#bilimark-panel.bm-overlay {
    position: fixed;
    z-index: 9999;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
}
/* 嵌入模式（稍后再看 /list/watchlater）：该页是非 jinkela 的另一套 bundle，in-flow 注入
   安全，按原方案插在弹幕盒上方、随页面正常流排布。 */
#bilimark-panel.bm-inline {
    position: relative;
    z-index: 2;
    margin-bottom: 8px;
}
#bilimark-panel * {
    pointer-events: auto;
}
#bilimark-panel.bm-dark {
    background: #1a1a1a;
    border-color: #333;
    color: #e5eaf3;
}
.bm-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 44px;
    padding: 0 16px;
    cursor: pointer;
    user-select: none;
    background: #f6f7f8;
    color: #18191c;
}
.bm-header:hover { background: #f1f2f3; }
.bm-title-row {
    display: flex;
    align-items: center;
    min-width: 0;
    font-weight: 700;
    font-size: 14px;
    line-height: 1;
    color: #18191c;
}
.bm-header-actions {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    flex: 0 0 auto;
}
.bm-toggle {
    width: 20px;
    height: 20px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: #61666d;
    flex-shrink: 0;
}
.bm-toggle svg {
    display: block;
    transition: transform 0.2s ease;
    transform: rotate(0deg);
}
.bm-header[data-expanded="true"] .bm-toggle svg {
    transform: rotate(180deg);
}
.bm-header:hover .bm-toggle {
    color: #18191c;
}
.bm-body { padding: 8px 0; max-height: 360px; overflow-y: auto; background: #fff; }
.bm-loading {
    padding: 8px 12px;
    color: #888;
    font-size: 12px;
}
.bm-notice { padding: 12px; color: #888; font-size: 12px; }
.bm-error-text { padding: 8px 12px; color: #e84e40; font-size: 12px; }
.bm-retry {
    margin: 0 12px 8px;
    padding: 4px 10px;
    border-radius: 3px;
    border: 1px solid #e84e40;
    background: transparent;
    color: #e84e40;
    cursor: pointer;
    font-size: 12px;
}
.bm-retry:hover { background: rgba(232,78,64,0.08); }
`;

export class PanelController {
    private panel: HTMLDivElement | null = null;
    private state: PanelState = 'collapsed';
    private expanded = false;
    /** 最近一次渲染的 .bm-body，收起时仅隐藏、不销毁，再展开直接复用,避免重复生成。 */
    private lastBody: HTMLElement | null = null;
    private onExpandCallback: (() => void) | null = null;
    private onRegenCallback: (() => void) | null = null;
    /** 悬浮面板对齐的锚点（右栏 `.right-container`），用于计算 left/top/width。 */
    private anchor: Element | null = null;
    private repositionHandler: (() => void) | null = null;
    private repositionTimer: number | null = null;

    inject(): boolean {
        if (document.getElementById(PANEL_ID)) {
            console.info('[BiliMark][bilibili][PanelController] panel already exists');
            return true;
        }

        const danmakuBox = this.findDanmakuBox();
        if (!danmakuBox) {
            console.info('[BiliMark][bilibili][PanelController] danmaku box not found');
            return false;
        }

        this.injectStyles();

        const mode = this.resolveMode();
        const panel = document.createElement('div');
        panel.id = PANEL_ID;
        panel.classList.add(mode === 'overlay' ? 'bm-overlay' : 'bm-inline');
        panel.style.pointerEvents = 'auto';
        panel.appendChild(this.buildCollapsedHeader());
        this.panel = panel;

        if (mode === 'overlay') {
            // 视频页 /video/*：整片右栏（`.right-container` 及内部 `#danmukuBox` 等）都在
            // jinkela 的 reconcile 范围内，「框架挂载过程中」就存在的外来子节点会顶错它按
            // 下标管理的子序列（insertUpAvatar / arr[i].style 崩）并被 diff 掉（一闪即逝）。
            // 故挂到 document.body（jinkela/biliMirror 都管不到），再用 reposition() 把面板
            // 对齐到弹幕盒顶部，正好盖在弹幕列表上沿。
            document.body.appendChild(panel);
            this.anchor = danmakuBox;
            this.startRepositionTracking();
        } else {
            // 稍后再看 /list/watchlater：非 jinkela 页面，in-flow 注入安全，按原方案插在
            // 弹幕盒上方（作为其前一个兄弟节点）。
            danmakuBox.parentElement?.insertBefore(panel, danmakuBox);
        }

        this.bindHeaderClick();
        console.info('[BiliMark][bilibili][PanelController] panel injected', {
            mode,
            anchorTag: danmakuBox.tagName,
            anchorId: danmakuBox.getAttribute('id') ?? '',
            anchorClass: danmakuBox.getAttribute('class') ?? '',
        });
        return true;
    }

    /** 视频页用悬浮（overlay），稍后再看页用嵌入（inline，非 jinkela 可安全 in-flow）。 */
    private resolveMode(): 'overlay' | 'inline' {
        return location.pathname.includes('/list/watchlater') ? 'inline' : 'overlay';
    }

    /**
     * 定位弹幕盒：overlay 模式据此对齐悬浮面板，inline 模式据此插在它前面。
     * 仅 inline 模式会往它的父节点插节点（watchlater 非 jinkela，安全）。
     */
    private findDanmakuBox(): Element | null {
        const candidates = ['#danmukuBox', '.bui-collapse-wrap', '.danmaku-box', '[class*="danmaku"]'];
        for (const selector of candidates) {
            const match = document.querySelector(selector);
            if (!match) continue;
            console.info('[BiliMark][bilibili][PanelController] found danmaku box', {
                selector,
                tag: match.tagName,
                id: match.getAttribute('id') ?? '',
                className: match.getAttribute('class') ?? '',
            });
            return match;
        }
        return null;
    }

    /** 绑定滚动/缩放监听 + 低频兜底定时器，让悬浮面板持续对齐右栏。 */
    private startRepositionTracking() {
        const handler = () => this.reposition();
        this.repositionHandler = handler;
        // capture:true 以捕获右栏内部滚动容器的滚动；passive 不阻塞滚动性能。
        window.addEventListener('scroll', handler, { passive: true, capture: true });
        window.addEventListener('resize', handler, { passive: true });
        // 兜底：影院模式切换、广告异步加载等会改变右栏布局，scroll/resize 之外也要跟随。
        this.repositionTimer = window.setInterval(handler, 500);
        this.reposition();
    }

    private stopRepositionTracking() {
        if (this.repositionHandler) {
            window.removeEventListener('scroll', this.repositionHandler, { capture: true });
            window.removeEventListener('resize', this.repositionHandler);
            this.repositionHandler = null;
        }
        if (this.repositionTimer !== null) {
            clearInterval(this.repositionTimer);
            this.repositionTimer = null;
        }
    }

    /** 把悬浮面板对齐到右栏顶部：left/width 取右栏，top 贴右栏顶（随其滚动）。 */
    private reposition() {
        if (!this.panel) return;
        if (!this.anchor || !this.anchor.isConnected) {
            // 锚点被 SPA 切走/尚未就绪：尝试重新解析。
            const next = this.findDanmakuBox();
            if (!next) {
                this.panel.style.display = 'none';
                return;
            }
            this.anchor = next;
        }
        const rect = this.anchor.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) {
            this.panel.style.display = 'none';
            return;
        }
        this.panel.style.display = '';
        this.panel.style.left = `${Math.round(rect.left)}px`;
        this.panel.style.top = `${Math.round(rect.top)}px`;
        this.panel.style.width = `${Math.round(rect.width)}px`;
    }

    private injectStyles() {
        if (!document.getElementById(STYLE_ID)) {
            const style = document.createElement('style');
            style.id = STYLE_ID;
            style.textContent = CSS;
            document.head.appendChild(style);
        }
    }

    /**
     * 用 createElement 构建折叠态头部，元素之间不留任何空白文本节点。
     * （早先用多行缩进 innerHTML 会生成 nodeType=3 的空白文本节点，B 站 biliMirror
     * 的 DOM 序列化器假定子节点皆为元素、直接 setAttribute/读 tagName，碰到这些文本
     * 节点就抛错并中断镜像链路，导致页面图片不再加载——故折叠态必须纯元素构建。）
     */
    private buildCollapsedHeader(): HTMLElement {
        const header = document.createElement('div');
        header.className = 'bm-header';
        header.dataset.expanded = String(this.expanded);

        const titleRow = document.createElement('div');
        titleRow.className = 'bm-title-row';

        const name = document.createElement('span');
        name.textContent = 'BiliMark';

        titleRow.appendChild(name);
        header.appendChild(titleRow);

        const actions = document.createElement('div');
        actions.className = 'bm-header-actions';

        const toggle = document.createElement('span');
        toggle.className = 'bm-toggle';
        toggle.setAttribute('aria-hidden', 'true');
        const chevronSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        chevronSvg.setAttribute('width', '18');
        chevronSvg.setAttribute('height', '18');
        chevronSvg.setAttribute('viewBox', '0 0 16 16');
        chevronSvg.setAttribute('fill', 'none');
        const chevronPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        // 与 B站 mini-header__arrow 同款填充路径，原始 9×9 viewBox 等比放大到 16×16
        chevronPath.setAttribute('fill-rule', 'evenodd');
        chevronPath.setAttribute('clip-rule', 'evenodd');
        chevronPath.setAttribute('d', 'M13.34 6.05C13.18 5.88 12.89 5.88 12.71 6.05L7.85 10.93L2.97 6.05C2.80 5.88 2.52 5.88 2.35 6.05C2.17 6.23 2.17 6.51 2.35 6.68L7.32 11.66C7.61 11.95 8.08 11.95 8.37 11.66L13.34 6.68C13.52 6.51 13.52 6.23 13.34 6.05Z');
        chevronPath.setAttribute('fill', 'currentColor');
        chevronSvg.appendChild(chevronPath);
        toggle.appendChild(chevronSvg);
        actions.appendChild(toggle);

        header.appendChild(actions);

        return header;
    }

    private bindHeaderClick() {
        const header = this.panel?.querySelector('.bm-header');
        if (!header) return;

        header.addEventListener('click', (e) => {
            const target = e.target instanceof Element ? e.target : null;
            console.info('[BiliMark][bilibili][PanelController] header click', {
                targetTag: target?.tagName ?? null,
                targetClass: target?.getAttribute('class') ?? null,
            });

            e.preventDefault();
            e.stopPropagation();

            this.toggleExpand();
        }, true);
    }

    private toggleExpand() {
        this.expanded = !this.expanded;
        console.info('[BiliMark][bilibili][PanelController] toggle expand', {
            expanded: this.expanded,
            state: this.state,
        });
        this.updateHeader();
        if (this.expanded) {
            if (this.lastBody) {
                // 已有渲染结果：直接复用,不重新生成(避免再次调用 Gemini)。
                this.lastBody.style.display = '';
            } else {
                // 从未生成过：触发首次生成。
                this.onExpandCallback?.();
            }
        } else if (this.lastBody) {
            // 收起仅隐藏,保留内容以便再展开复用。
            this.lastBody.style.display = 'none';
        }
    }

    private removeBody() {
        this.panel?.querySelector('.bm-body')?.remove();
    }

    /** 统一挂载 body：清掉旧的、缓存为 lastBody、按当前展开态设可见性后挂入面板。 */
    private attachBody(body: HTMLElement) {
        if (!this.panel) return;
        this.removeBody();
        this.lastBody = body;
        body.style.display = this.expanded ? '' : 'none';
        this.panel.appendChild(body);
    }

    private updateHeader() {
        const header = this.panel?.querySelector('.bm-header');
        if (!header) return;
        header.setAttribute('data-expanded', String(this.expanded));
    }

    setState(state: PanelState, payload?: { track?: SubtitleTrack; outline?: Outline; errorMsg?: string }) {
        this.state = state;
        if (!this.panel) return;

        const body = document.createElement('div');
        body.className = 'bm-body';

        switch (state) {
            case 'loading': {
                const loading = document.createElement('div');
                loading.className = 'bm-loading';
                loading.textContent = '正在通过 AI 整理字幕…';
                body.appendChild(loading);
                break;
            }
            case 'noSubtitle': {
                const notice = document.createElement('div');
                notice.className = 'bm-notice';
                notice.textContent = '暂无字幕，BiliMark 不可用';
                body.appendChild(notice);
                break;
            }
            case 'error': {
                const errText = document.createElement('div');
                errText.className = 'bm-error-text';
                errText.textContent = payload?.errorMsg ?? '生成失败，请重试';
                body.appendChild(errText);
                const retry = document.createElement('button');
                retry.className = 'bm-retry';
                retry.textContent = '重试';
                retry.addEventListener('click', () => this.onRegenCallback?.());
                body.appendChild(retry);
                break;
            }
        }

        this.attachBody(body);
    }

    setBodyContent(el: HTMLElement) {
        if (!this.panel) return;
        const body = document.createElement('div');
        body.className = 'bm-body';
        body.appendChild(el);
        this.attachBody(body);
    }

    onExpand(cb: () => void) { this.onExpandCallback = cb; }
    onRegen(cb: () => void) { this.onRegenCallback = cb; }

    reset() {
        this.expanded = false;
        this.state = 'collapsed';
        this.lastBody = null;
        this.stopRepositionTracking();
        this.panel?.remove();
        this.panel = null;
        this.anchor = null;
    }

    isExpanded() { return this.expanded; }
}
