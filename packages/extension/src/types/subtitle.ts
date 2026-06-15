export interface SubtitleCue {
    startMs: number;
    text: string;
}

export interface SubtitleTrack {
    cues: SubtitleCue[];
}
