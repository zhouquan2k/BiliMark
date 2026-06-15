const GEMINI_URL = 'https://gemini.google.com/app';
const GEMINI_MATCH = 'gemini.google.com';
const READY_TIMEOUT_MS = 30_000;

type PendingReady = {
    resolve: () => void;
    reject: (error: Error) => void;
    timeoutId: ReturnType<typeof setTimeout>;
};

export interface GeminiTabSession {
    tabId: number;
    reusedExisting: boolean;
}

export interface ForegroundRestore {
    tabId?: number;
    windowId?: number;
}

export class AiTabManager {
    private readyResolvers = new Map<number, PendingReady>();

    constructor() {
        console.info('[BiliMark][background][AiTabManager] listen for READY messages');

        // Listen for READY signals from the Gemini content script
        chrome.runtime.onMessage.addListener((msg, sender) => {
            if (msg?.type === 'READY' && sender.tab?.id !== undefined) {
                console.info('[BiliMark][background][AiTabManager] Gemini tab ready', {
                    tabId: sender.tab.id,
                });
                const pending = this.readyResolvers.get(sender.tab.id);
                if (pending) {
                    clearTimeout(pending.timeoutId);
                    pending.resolve();
                }
                this.readyResolvers.delete(sender.tab.id);
            }
        });
    }

    async getOrCreateTab(): Promise<GeminiTabSession> {
        const existing = await this.findExistingTab();
        if (existing !== null) {
            console.info('[BiliMark][background][AiTabManager] reuse Gemini tab', {
                tabId: existing,
            });
            await this.ensureGeminiContentScript(existing);
            return { tabId: existing, reusedExisting: true };
        }

        const tab = await chrome.tabs.create({ url: GEMINI_URL, active: false });
        if (tab.id === undefined) throw new Error('Failed to create Gemini tab');
        console.info('[BiliMark][background][AiTabManager] create Gemini tab', {
            tabId: tab.id,
            url: GEMINI_URL,
        });
        try {
            await this.ensureGeminiContentScript(tab.id);
            return { tabId: tab.id, reusedExisting: false };
        } catch (error) {
            await this.closeTab(tab.id);
            throw error;
        }
    }

    private async findExistingTab(): Promise<number | null> {
        const tabs = await chrome.tabs.query({ url: `*://${GEMINI_MATCH}/*` });
        return tabs[0]?.id ?? null;
    }

    private async ensureGeminiContentScript(tabId: number): Promise<void> {
        const hasReceiver = await this.pingContentScript(tabId);
        if (hasReceiver) {
            console.info('[BiliMark][background][AiTabManager] Gemini content script already available', {
                tabId,
            });
            return;
        }

        console.info('[BiliMark][background][AiTabManager] inject Gemini content script', {
            tabId,
        });

        try {
            // gemini-main.js must run in MAIN world so execCommand fires trusted Quill events.
            // gemini.js handles Chrome messaging in isolated world and bridges via postMessage.
            await chrome.scripting.executeScript({
                target: { tabId },
                files: ['gemini-main.js'],
                world: 'MAIN' as chrome.scripting.ExecutionWorld,
            });
            await chrome.scripting.executeScript({
                target: { tabId },
                files: ['gemini.js'],
            });
        } catch (error) {
            console.error('[BiliMark][background][AiTabManager] failed to inject Gemini content script', {
                tabId,
                error: String(error),
            });
            throw new Error(`Failed to inject Gemini content script into tab ${tabId}: ${String(error)}`);
        }
    }

    private pingContentScript(tabId: number): Promise<boolean> {
        return new Promise((resolve) => {
            chrome.tabs.sendMessage(tabId, { type: 'PING' }, () => {
                if (chrome.runtime.lastError) {
                    console.info('[BiliMark][background][AiTabManager] PING receiver unavailable', {
                        tabId,
                        error: chrome.runtime.lastError.message,
                    });
                    resolve(false);
                    return;
                }
                resolve(true);
            });
        });
    }

    waitUntilReady(tabId: number): Promise<void> {
        return new Promise((resolve, reject) => {
            console.info('[BiliMark][background][AiTabManager] wait for Gemini tab ready', {
                tabId,
            });

            // If we already got a READY before this call (e.g. tab was pre-existing and ready),
            // the content script will re-signal on message request; use a ping approach.
            const timeoutId = setTimeout(() => {
                const pending = this.readyResolvers.get(tabId);
                if (!pending) return;

                this.readyResolvers.delete(tabId);
                console.warn('[BiliMark][background][AiTabManager] wait for READY timed out', {
                    tabId,
                });
                pending.reject(new Error(`Gemini content script not ready in tab ${tabId} within ${READY_TIMEOUT_MS}ms`));
            }, READY_TIMEOUT_MS);

            this.readyResolvers.set(tabId, { resolve, reject, timeoutId });

            // Ping the tab to request a ready signal (in case it's already loaded)
            chrome.tabs.sendMessage(tabId, { type: 'PING' }, () => {
                // Ignore errors — if content script not yet injected, READY will come on its own
                if (chrome.runtime.lastError) {
                    console.info('[BiliMark][background][AiTabManager] initial PING not delivered yet', {
                        tabId,
                        error: chrome.runtime.lastError.message,
                    });
                }
            });
        });
    }

    /** 记录用户当前所在的标签页与窗口,供生成结束后还原焦点。 */
    async captureActiveContext(): Promise<ForegroundRestore> {
        try {
            const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
            return { tabId: tab?.id, windowId: tab?.windowId };
        } catch (error) {
            console.warn('[BiliMark][background][AiTabManager] failed to capture active context', {
                error: String(error),
            });
            return {};
        }
    }

    /**
     * 把 Gemini 标签页切到前台并聚焦其窗口。
     * 后台标签页会被 Chrome 引擎节流(rAF 暂停、定时器压到 ≥1s),
     * 导致 Gemini 流式渲染停滞;切到前台可解除节流,显著缩短获取总结的耗时。
     */
    async bringTabToForeground(tabId: number): Promise<void> {
        try {
            const tab = await chrome.tabs.get(tabId);
            await chrome.tabs.update(tabId, { active: true });
            if (tab.windowId !== undefined) {
                await chrome.windows.update(tab.windowId, { focused: true });
            }
            console.info('[BiliMark][background][AiTabManager] bring Gemini tab to foreground', {
                tabId,
                windowId: tab.windowId,
            });
        } catch (error) {
            console.warn('[BiliMark][background][AiTabManager] failed to bring Gemini tab to foreground', {
                tabId,
                error: String(error),
            });
        }
    }

    /** 把焦点还给用户原来的标签页/窗口;失败静默(标签页可能已关闭)。 */
    async restoreForeground(ctx: ForegroundRestore): Promise<void> {
        if (ctx.tabId !== undefined) {
            try {
                await chrome.tabs.update(ctx.tabId, { active: true });
            } catch (error) {
                console.info('[BiliMark][background][AiTabManager] failed to restore active tab', {
                    tabId: ctx.tabId,
                    error: String(error),
                });
            }
        }
        if (ctx.windowId !== undefined) {
            try {
                await chrome.windows.update(ctx.windowId, { focused: true });
            } catch (error) {
                console.info('[BiliMark][background][AiTabManager] failed to restore focused window', {
                    windowId: ctx.windowId,
                    error: String(error),
                });
            }
        }
    }

    async releaseTab(session: GeminiTabSession): Promise<void> {
        if (session.reusedExisting) {
            console.info('[BiliMark][background][AiTabManager] keep reused Gemini tab open', {
                tabId: session.tabId,
            });
            return;
        }

        await this.closeTab(session.tabId);
    }

    private async closeTab(tabId: number): Promise<void> {
        try {
            await chrome.tabs.remove(tabId);
            console.info('[BiliMark][background][AiTabManager] close Gemini tab', {
                tabId,
            });
        } catch (error) {
            const message = String(error);
            if (message.includes('No tab with id') || message.includes('Tabs cannot be edited right now')) {
                console.info('[BiliMark][background][AiTabManager] Gemini tab already unavailable during close', {
                    tabId,
                    error: message,
                });
                return;
            }
            console.warn('[BiliMark][background][AiTabManager] failed to close Gemini tab', {
                tabId,
                error: message,
            });
        }
    }
}
