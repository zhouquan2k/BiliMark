import type { Outline } from '../types/outline';
import type { SubtitleTrack } from '../types/subtitle';
import { buildOutlinePrompt, parseOutlineResponse } from './outlineFormat';

type OrganizeRequest = { type: 'ORGANIZE'; prompt: string; track: SubtitleTrack };
type OrganizeResponse = { type: 'ORGANIZE_RESULT'; outline: Outline } | { type: 'ORGANIZE_ERROR'; error: string };

export class OutlineGenerator {
    buildPrompt(track: SubtitleTrack): string {
        return buildOutlinePrompt(track);
    }

    parseResponse(text: string, track: SubtitleTrack): Outline {
        return parseOutlineResponse(text, track);
    }

    async generate(track: SubtitleTrack): Promise<Outline> {
        const prompt = this.buildPrompt(track);
        return new Promise((resolve, reject) => {
            const msg: OrganizeRequest = { type: 'ORGANIZE', prompt, track };
            chrome.runtime.sendMessage(msg, (response: OrganizeResponse) => {
                if (chrome.runtime.lastError) {
                    reject(new Error(chrome.runtime.lastError.message));
                    return;
                }
                if (response.type === 'ORGANIZE_RESULT') {
                    resolve(response.outline);
                } else {
                    reject(new Error(response.error));
                }
            });
        });
    }
}
