import { IPlatform } from './IPlatform';

/** 本地预览 / 自动测试：广告直接当成看完（激励广告延迟 0.3 秒返回 true），不报错 */
export class MockPlatform implements IPlatform {
    readonly name = 'mock';
    async init() { /* nothing */ }
    loadingFinished() { console.log('[mock] loadingFinished'); }
    gameplayStart() { /* nothing */ }
    gameplayStop() { /* nothing */ }
    async showInterstitial(onStart: () => void) {
        onStart();
        console.log('[mock] interstitial');
    }
    async showRewarded(onStart: () => void): Promise<boolean> {
        onStart();
        await new Promise((r) => setTimeout(r, 300));
        console.log('[mock] rewarded -> true');
        return true;
    }
}
