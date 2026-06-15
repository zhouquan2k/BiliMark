/**
 * Gemini content script — ISOLATED world.
 * Handles Chrome extension messaging (PING / PROMPT / READY) and bridges
 * DOM automation requests to the MAIN world sibling (gemini/main.ts) via
 * window.postMessage, because execCommand only fires trusted Quill events
 * when running in the page's main JavaScript context.
 */
import { findInput } from '../vendor/jarvis-dom-chat/domChatCore';

let requestId = 0;
const pendingRequests = new Map<number, {
    resolve: (text: string) => void;
    reject: (e: Error) => void;
}>();

window.addEventListener('message', (event: MessageEvent) => {
    if (event.source !== window) return;
    const msg = event.data as Record<string, unknown>;
    if (msg?.source !== 'bilimark-main') return;

    const id = msg.id as number;
    const pending = pendingRequests.get(id);
    if (!pending) return;
    pendingRequests.delete(id);

    if (msg.type === 'REPLY_DONE') {
        pending.resolve(msg.text as string);
    } else if (msg.type === 'INJECT_ERROR') {
        pending.reject(new Error(msg.error as string));
    }
});

function isReady(): boolean {
    return findInput(document, 'gemini') !== null;
}

function sendReadySignal() {
    chrome.runtime.sendMessage({ type: 'READY' });
}

function waitAndSignalReady() {
    if (isReady()) {
        sendReadySignal();
        return;
    }
    const observer = new MutationObserver(() => {
        if (isReady()) {
            observer.disconnect();
            sendReadySignal();
        }
    });
    observer.observe(document.body ?? document.documentElement, {
        childList: true,
        subtree: true,
    });
    setTimeout(() => {
        observer.disconnect();
        sendReadySignal();
    }, 10_000);
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type === 'PING') {
        if (isReady()) sendReadySignal();
        sendResponse({});
        return false;
    }

    if (msg?.type === 'PROMPT') {
        const id = ++requestId;
        pendingRequests.set(id, {
            resolve: (text) => sendResponse({ type: 'RESPONSE', text }),
            reject: (e) => sendResponse({ type: 'RESPONSE_ERROR', error: e.message })
        });
        window.postMessage({
            source: 'bilimark-isolated',
            type: 'INJECT_PROMPT',
            id,
            prompt: msg.prompt as string
        }, window.location.origin);
        return true;
    }

    return false;
});

waitAndSignalReady();
