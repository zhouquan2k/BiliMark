import type { Outline, OutlineNode } from '../types/outline';

function formatMs(ms: number): string {
    const total = Math.floor(ms / 1000);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export class OutlineTreeView {
    private nodeClickCallback: ((startMs: number) => void) | null = null;

    render(outline: Outline): HTMLElement {
        const container = document.createElement('div');
        container.className = 'bm-outline-tree';

        for (const chapter of outline.nodes) {
            container.appendChild(this.renderChapter(chapter));
        }

        return container;
    }

    private renderChapter(chapter: OutlineNode): HTMLElement {
        const wrapper = document.createElement('div');
        wrapper.className = 'bm-chapter';

        const childList = document.createElement('div');
        childList.className = 'bm-paragraph-list';
        childList.style.display = 'none';

        for (const summary of chapter.children) {
            childList.appendChild(this.renderSummary(summary));
        }

        const header = this.renderRow({
            arrowClass: 'bm-node-arrow',
            paddingLeft: 12,
            collapsible: childList,
            title: chapter.title,
            titleStyle: 'font-weight: 500; flex: 1; cursor: pointer;',
            startMs: chapter.startMs,
        });
        header.className = 'bm-chapter-header';

        wrapper.appendChild(header);
        wrapper.appendChild(childList);
        return wrapper;
    }

    private renderSummary(summary: OutlineNode): HTMLElement {
        const wrapper = document.createElement('div');
        wrapper.className = 'bm-paragraph-wrapper';

        const detailList = document.createElement('div');
        detailList.className = 'bm-detail-list';
        detailList.style.display = 'none';

        for (const detail of summary.children) {
            detailList.appendChild(this.renderDetail(detail));
        }

        const hasDetails = summary.children.length > 0;
        const row = this.renderRow({
            arrowClass: 'bm-node-arrow',
            paddingLeft: 28,
            collapsible: hasDetails ? detailList : null,
            title: summary.title || summary.text,
            titleStyle: 'flex: 1; cursor: pointer; color: #222; font-size: 13px;',
            startMs: summary.startMs,
        });
        row.className = 'bm-paragraph';

        wrapper.appendChild(row);
        if (hasDetails) wrapper.appendChild(detailList);
        return wrapper;
    }

    private renderDetail(detail: OutlineNode): HTMLElement {
        const row = document.createElement('div');
        row.className = 'bm-detail';
        row.style.cssText = `
            display: flex; align-items: baseline; gap: 8px;
            padding: 3px 12px 3px 48px; cursor: pointer; line-height: 1.5;
        `;
        row.addEventListener('mouseenter', () => { row.style.background = 'rgba(0,0,0,0.03)'; });
        row.addEventListener('mouseleave', () => { row.style.background = ''; });

        const text = document.createElement('span');
        text.style.cssText = 'font-size: 12px; color: #666; flex: 1;';
        text.textContent = detail.text || detail.title;

        const ts = document.createElement('span');
        ts.style.cssText = 'color: #00aeec; font-size: 11px; white-space: nowrap; flex-shrink: 0;';
        ts.textContent = `[${formatMs(detail.startMs)}]`;

        row.appendChild(text);
        row.appendChild(ts);
        row.addEventListener('click', () => this.nodeClickCallback?.(detail.startMs));

        return row;
    }

    /**
     * Builds an "arrow + title + timestamp" row. The title seeks on click; the arrow
     * (when `collapsible` is given) toggles the child container, which starts hidden.
     */
    private renderRow(opts: {
        arrowClass: string;
        paddingLeft: number;
        collapsible: HTMLElement | null;
        title: string;
        titleStyle: string;
        startMs: number;
    }): HTMLElement {
        const row = document.createElement('div');
        row.style.cssText = `
            display: flex; align-items: baseline; gap: 6px;
            padding: 5px 12px 5px ${opts.paddingLeft}px; cursor: default;
        `;

        const arrow = document.createElement('span');
        arrow.className = opts.arrowClass;
        arrow.style.cssText = 'color: #888; font-size: 10px; flex-shrink: 0; width: 12px; text-align: center;';
        if (opts.collapsible) {
            arrow.style.cursor = 'pointer';
            arrow.textContent = '▸';
            arrow.addEventListener('click', (e) => {
                e.stopPropagation();
                const collapsed = opts.collapsible!.style.display === 'none';
                opts.collapsible!.style.display = collapsed ? '' : 'none';
                arrow.textContent = collapsed ? '▾' : '▸';
            });
        }

        const titleEl = document.createElement('span');
        titleEl.style.cssText = opts.titleStyle;
        titleEl.textContent = opts.title;
        titleEl.addEventListener('click', () => this.nodeClickCallback?.(opts.startMs));

        const ts = document.createElement('span');
        ts.style.cssText = 'color: #00aeec; font-size: 11px; white-space: nowrap; flex-shrink: 0;';
        ts.textContent = `[${formatMs(opts.startMs)}]`;

        row.appendChild(arrow);
        row.appendChild(titleEl);
        row.appendChild(ts);
        return row;
    }

    onNodeClick(cb: (startMs: number) => void) {
        this.nodeClickCallback = cb;
    }
}
