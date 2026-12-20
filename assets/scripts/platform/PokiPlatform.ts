import { IPlatform } from './IPlatform';

/**
 * Poki SDK v2（https://sdk.poki.com/）。SDK 脚本在 build-templates/web-mobile/index.html 里加载。
 * 接口名以官方文档为准：init / gameLoadingFinished / gameplayStart / gameplayStop /
 * commercialBreak(beforeBreak) / rewardedBreak(beforeBreak) → Promise<boolean>。
 */
export class PokiPlatform implements IPlatform {
    readonly name = 'poki';
    private sdk: any;
    private playing = false;

    constructor() {
        this.sdk = (globalThis as any).PokiSDK;
    }

    async init() {
        try {
            await this.sdk.init();
        } catch (e) {
            // 广告拦截插件会让 init 失败：游戏照常运行，广告调用会直接返回
            console.warn('[poki] init failed (adblock?)', e);
        }
        // 本地开发（localhost）打开调试模式：广告用 SDK 的模拟广告
        if (typeof location !== 'undefined' && /localhost|127\.0\.0\.1/.test(location.hostname)) {
            try { this.sdk.setDebug?.(true); } catch { /* ignore */ }
        }
    }

    loadingFinished() {
        try { this.sdk.gameLoadingFinished(); } catch { /* ignore */ }
    }

    gameplayStart() {
        if (this.playing) return;
        this.playing = true;
        try { this.sdk.gameplayStart(); } catch { /* ignore */ }
    }

    gameplayStop() {
        if (!this.playing) return;
        this.playing = false;
        try { this.sdk.gameplayStop(); } catch { /* ignore */ }
    }

    async showInterstitial(onStart: () => void) {
        try {
            await this.sdk.commercialBreak(onStart);
        } catch (e) {
            console.warn('[poki] commercialBreak failed', e);
        }
    }

    async showRewarded(onStart: () => void): Promise<boolean> {
        try {
            return !!(await this.sdk.rewardedBreak(onStart));
        } catch (e) {
            console.warn('[poki] rewardedBreak failed', e);
            return false;
        }
    }
}
