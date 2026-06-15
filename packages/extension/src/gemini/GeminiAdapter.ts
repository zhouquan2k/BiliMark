import { injectPrompt, observeReply } from '../vendor/jarvis-dom-chat/domChatObserver';
import { findInput } from '../vendor/jarvis-dom-chat/domChatCore';
import type { AiSiteAdapter } from '../types/adapter';

export class GeminiAdapter implements AiSiteAdapter {
    private pendingText: string = '';

    isReady(): boolean {
        return findInput(document, 'gemini') !== null;
    }

    async fillPrompt(text: string): Promise<void> {
        this.pendingText = text;
    }

    async submit(): Promise<void> {
        // injectPrompt handles fill + submit atomically
    }

    async awaitResponse(): Promise<string> {
        return new Promise((resolve, reject) => {
            injectPrompt(document, 'gemini', this.pendingText).then((result) => {
                if (!result.ok) {
                    reject(new Error(`Prompt injection failed at stage: ${result.stage} — ${result.message}`));
                    return;
                }
                observeReply(document, 'gemini', {
                    onDone: (text) => resolve(text),
                });
            }).catch(reject);
        });
    }

    extractText(): string {
        return this.pendingText;
    }
}
