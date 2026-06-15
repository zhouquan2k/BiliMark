import { OrganizeOrchestrator } from './OrganizeOrchestrator';

function bootstrapBackground(): void {
    console.info('[BiliMark][background] bootstrap start');

    const orchestrator = new OrganizeOrchestrator();
    orchestrator.register();

    console.info('[BiliMark][background] bootstrap complete');
}

try {
    bootstrapBackground();
} catch (error) {
    console.error('[BiliMark][background] bootstrap failed', error);
    throw error;
}
