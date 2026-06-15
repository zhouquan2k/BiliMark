import type { SubtitleTrack } from '../types/subtitle';

function formatMs(ms: number): string {
    const total = Math.floor(ms / 1000);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export class SubtitleListView {
    private cueClickCallback: ((startMs: number) => void) | null = null;

    render(track: SubtitleTrack): HTMLElement {
        const container = document.createElement('div');
        container.className = 'bm-subtitle-list';
        container.style.cssText = 'padding: 0;';

        for (const cue of track.cues) {
            const row = document.createElement('div');
            row.className = 'bm-cue-row';
            row.style.cssText = `
                display: flex; align-items: baseline; gap: 8px;
                padding: 4px 12px; cursor: pointer; line-height: 1.4;
            `;
            row.addEventListener('mouseenter', () => { row.style.background = 'rgba(0,0,0,0.04)'; });
            row.addEventListener('mouseleave', () => { row.style.background = ''; });

            const ts = document.createElement('span');
            ts.style.cssText = 'color: #00aeec; font-size: 11px; white-space: nowrap; flex-shrink: 0;';
            ts.textContent = `[${formatMs(cue.startMs)}]`;

            const text = document.createElement('span');
            text.style.cssText = 'font-size: 12px;';
            text.textContent = cue.text;

            row.appendChild(ts);
            row.appendChild(text);

            row.addEventListener('click', () => this.cueClickCallback?.(cue.startMs));
            container.appendChild(row);
        }

        return container;
    }

    onCueClick(cb: (startMs: number) => void) {
        this.cueClickCallback = cb;
    }
}
