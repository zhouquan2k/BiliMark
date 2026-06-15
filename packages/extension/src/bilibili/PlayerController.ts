export class PlayerController {
    seekTo(ms: number) {
        const video = document.querySelector<HTMLVideoElement>('video');
        if (!video) return;
        video.currentTime = ms / 1000;
        if (video.paused) video.play().catch(() => undefined);
    }
}
