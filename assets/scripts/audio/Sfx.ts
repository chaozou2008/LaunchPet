import { AudioClip, AudioSource, Node, resources, sys } from 'cc';

// 音效 + 背景音乐。音频全部由 tools/synth_sfx.py 程序合成（无第三方素材）。
// 浏览器要求用户交互后才能出声：第一次点击（PLAY 等）时调用 Sfx.unlock() 开始播背景音乐。
// 广告期间（阶段 5）调用 Sfx.suspend(true) 静音。

const NAMES = ['stretch', 'launch', 'bounce', 'trampoline', 'coin', 'ring', 'thud', 'land', 'rocket', 'click', 'buy', 'record', 'bgm'] as const;
export type SfxName = typeof NAMES[number];
const MUTE_KEY = 'launchpet.mute';

const clips = new Map<SfxName, AudioClip>();
let fx: AudioSource | null = null;
let music: AudioSource | null = null;
let loop: AudioSource | null = null;
let muted = false;
let suspended = false;
let unlocked = false;
const lastPlay = new Map<SfxName, number>();

function load(name: SfxName): Promise<void> {
    return new Promise((res) => resources.load(`audio/${name}`, AudioClip, (e, c) => { if (!e) clips.set(name, c); res(); }));
}

export const Sfx = {
    async init(parent: Node) {
        try { muted = sys.localStorage.getItem(MUTE_KEY) === '1'; } catch { /* ignore */ }
        const n = new Node('Audio');
        parent.addChild(n);
        fx = n.addComponent(AudioSource);
        music = n.addComponent(AudioSource);
        loop = n.addComponent(AudioSource);
        // 背景音乐（364 KB）不等：进游戏后再加载，减少首次下载；加载完如果已经解锁就开始播
        await Promise.all(NAMES.filter((n) => n !== 'bgm').map(load));
        music.loop = true;
        music.volume = 0.35;
        void load('bgm').then(() => {
            music!.clip = clips.get('bgm') ?? null;
            if (unlocked && !muted && !suspended) music!.play();
        });
        loop.clip = clips.get('rocket') ?? null;
        loop.loop = true;
        loop.volume = 0.45;
    },

    /** 第一次用户交互后调用：开始播背景音乐 */
    unlock() {
        if (unlocked) return;
        unlocked = true;
        if (!muted && !suspended) music?.play();
    },

    /**
     * 播放一次音效。minGap：同一音效的最短间隔（秒），避免连续吃金币时叠成噪音。
     */
    play(name: SfxName, volume = 1, minGap = 0.03) {
        if (muted || suspended || !fx) return;
        const c = clips.get(name);
        if (!c) return;
        const now = performance.now() / 1000;
        if (now - (lastPlay.get(name) ?? -1) < minGap) return;
        lastPlay.set(name, now);
        fx.playOneShot(c, volume);
    },

    /** 火箭推进的循环音 */
    setLoop(on: boolean) {
        if (!loop) return;
        const want = on && !muted && !suspended;
        if (want && !loop.playing) loop.play();
        else if (!want && loop.playing) loop.stop();
    },

    get muted() { return muted; },

    toggleMute(): boolean {
        muted = !muted;
        try { sys.localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch { /* ignore */ }
        if (muted) { music?.pause(); loop?.stop(); } else if (unlocked && !suspended) music?.play();
        return muted;
    },

    /** 广告期间整体静音（阶段 5 接 Poki SDK 时用） */
    suspend(on: boolean) {
        suspended = on;
        if (on) { music?.pause(); loop?.stop(); } else if (unlocked && !muted) music?.play();
    },
};
