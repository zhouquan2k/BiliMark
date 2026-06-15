export interface OutlineNode {
    title: string;
    text: string;
    startMs: number;
    children: OutlineNode[];
}

export interface Outline {
    nodes: OutlineNode[];
}
