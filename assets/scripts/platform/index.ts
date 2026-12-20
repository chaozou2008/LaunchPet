import { director } from 'cc';
import { Sfx } from '../audio/Sfx';
import { IPlatform } from './IPlatform';
import { MockPlatform } from './MockPlatform';
import { PokiPlatform } from './PokiPlatform';

/** 选择平台：页面里有 window.PokiSDK 就用 Poki（网址带 ?mock 强制用 Mock），否则 Mock。微信 / 抖音以后按 sys.platform 加。 */
function pick(): IPlatform {
    const forceMock = typeof location !== 'undefined' && location.search.indexOf('mock') >= 0;
    if (!forceMock && (globalThis as any).PokiSDK) return new PokiPlatform();
    return new MockPlatform();
}

export const Platform: IPlatform = pick();

/**
 * 广告封装：广告期间静音并暂停游戏（DESIGN.md：音量置 0、director.pause()），结束后恢复。
 * 激励广告只有返回 true 时才发奖励。同一时间只放一个广告。
 */
let busy = false;

function pauseAll() {
    Sfx.suspend(true);
    director.pause();
}

function resumeAll() {
    director.resume();
    Sfx.suspend(false);
}

export const Ads = {
    get busy() { return busy; },

    async interstitial(): Promise<void> {
        if (busy) return;
        busy = true;
        try {
            await Platform.showInterstitial(pauseAll);
        } finally {
            resumeAll();
            busy = false;
        }
    },

    async rewarded(): Promise<boolean> {
        if (busy) return false;
        busy = true;
        try {
            return await Platform.showRewarded(pauseAll);
        } finally {
            resumeAll();
            busy = false;
        }
    },
};
