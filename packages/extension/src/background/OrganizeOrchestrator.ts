import { AiTabManager } from './AiTabManager';
import type { Outline } from '../types/outline';
import type { SubtitleTrack } from '../types/subtitle';
import { parseOutlineResponse } from '../bilibili/outlineFormat';

type OrganizeRequest = { type: 'ORGANIZE'; prompt: string; track: SubtitleTrack };
type OrganizeResult = { type: 'ORGANIZE_RESULT'; outline: Outline } | { type: 'ORGANIZE_ERROR'; error: string };

export class OrganizeOrchestrator {
    private tabManager = new AiTabManager();

    register() {
        console.info('[BiliMark][background][OrganizeOrchestrator] register runtime listener');

        chrome.runtime.onMessage.addListener(
            (msg: OrganizeRequest, _sender, sendResponse: (r: OrganizeResult) => void) => {
                if (msg?.type !== 'ORGANIZE') return false;

                console.info('[BiliMark][background][OrganizeOrchestrator] receive ORGANIZE request', {
                    promptLength: msg.prompt.length,
                    cueCount: msg.track.cues.length,
                });

                this.handle(msg.prompt, msg.track)
                    .then((outline) => sendResponse({ type: 'ORGANIZE_RESULT', outline }))
                    .catch((e: unknown) => {
                        console.error('[BiliMark][background][OrganizeOrchestrator] ORGANIZE failed', e);
                        sendResponse({ type: 'ORGANIZE_ERROR', error: String(e) });
                    });

                return true; // async response
            }
        );
    }

    private async handle(prompt: string, track: SubtitleTrack): Promise<Outline> {
        console.info('[BiliMark][background][OrganizeOrchestrator] handle start', {
            promptLength: prompt.length,
            cueCount: track.cues.length,
        });
        const restoreCtx = await this.tabManager.captureActiveContext();
        const session = await this.tabManager.getOrCreateTab();
        try {
            await this.tabManager.waitUntilReady(session.tabId);
            // 切到前台,避免后台标签页节流冻结 Gemini 的流式渲染。
            await this.tabManager.bringTabToForeground(session.tabId);

            const text = await this.sendPromptToGemini(session.tabId, prompt);
            const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
            const tsLineCount = lines.filter((l) => /\[(?:\d{1,2}:)?\d{1,2}:\d{2}\]/.test(l)).length;
            console.info('[BiliMark][background][OrganizeOrchestrator] Gemini response received', {
                tabId: session.tabId,
                reusedExisting: session.reusedExisting,
                textLength: text.length,
                lineCount: lines.length,
                bracketedTimestampLines: tsLineCount,
            });
            const outline = parseOutlineResponse(text, track);
            console.info('[BiliMark][background][OrganizeOrchestrator] outline resolved', {
                chapters: outline.nodes.length,
                summaryStartsMs: outline.nodes.flatMap((c) => c.children.map((s) => s.startMs)),
            });
            return outline;
        } finally {
            // 先把焦点还给用户原来的标签页/窗口,再清理 Gemini 标签页。
            await this.tabManager.restoreForeground(restoreCtx);
            await this.tabManager.releaseTab(session);
        }
    }

    private sendPromptToGemini(tabId: number, prompt: string): Promise<string> {
        return new Promise((resolve, reject) => {
            chrome.tabs.sendMessage(tabId, { type: 'PROMPT', prompt }, (response) => {
                if (chrome.runtime.lastError) {
                    const message = chrome.runtime.lastError.message;
                    if (message?.includes('Receiving end does not exist')) {
                        reject(new Error(`Gemini content script unavailable in tab ${tabId}: ${message}`));
                        return;
                    }
                    reject(new Error(`Failed to deliver prompt to Gemini tab ${tabId}: ${message}`));
                    return;
                }
                if (response?.type === 'RESPONSE') {
                    resolve(response.text as string);
                } else if (response?.type === 'RESPONSE_ERROR') {
                    reject(new Error(`Gemini response failed in tab ${tabId}: ${String(response.error)}`));
                } else {
                    reject(new Error(`Unexpected response from Gemini tab ${tabId}`));
                }
            });
        });
    }

}
