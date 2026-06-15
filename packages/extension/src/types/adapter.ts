export interface AiSiteAdapter {
    fillPrompt(text: string): Promise<void>;
    submit(): Promise<void>;
    awaitResponse(): Promise<string>;
    extractText(): string;
}
