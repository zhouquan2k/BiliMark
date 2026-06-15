/**
 * Gemini DOM automation — runs in MAIN world so execCommand fires trusted events
 * that Quill's model recognizes, enabling the send button.
 *
 * Cannot use chrome.* APIs here. Communicates with the ISOLATED world sibling
 * (gemini/index.ts) via window.postMessage.
 */
import { injectPrompt, observeReply } from '../vendor/jarvis-dom-chat/domChatObserver';
import { BUILD_TAG } from '../buildTag';

console.info(`%c[BiliMark] build ${BUILD_TAG} (gemini-main / MAIN world)`, 'color:#00a1d6;font-weight:bold');

// Guard against double-injection (manifest static + dynamic injection on pre-existing tabs).
const w = window as unknown as Record<string, unknown>;
if (!w.__bilimarkMainLoaded) {
    w.__bilimarkMainLoaded = true;

    window.addEventListener('message', async (event: MessageEvent) => {
        if (event.source !== window) return;
        const msg = event.data as Record<string, unknown>;
        if (msg?.source !== 'bilimark-isolated' || msg?.type !== 'INJECT_PROMPT') return;

        const id = msg.id as number;
        const prompt = msg.prompt as string;

        const result = await injectPrompt(document, 'gemini', prompt);
        if (!result.ok) {
            window.postMessage({
                source: 'bilimark-main',
                type: 'INJECT_ERROR',
                id,
                error: `Prompt injection failed at stage: ${result.stage} — ${result.message}`
            }, window.location.origin);
            return;
        }

        observeReply(document, 'gemini', {
            onDone: (text) => {
                window.postMessage({
                    source: 'bilimark-main',
                    type: 'REPLY_DONE',
                    id,
                    text
                }, window.location.origin);
            }
        });
    });
}
