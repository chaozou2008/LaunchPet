/**
 * 平台适配层（DESIGN.md「技术方案 / 平台差异」）：广告和生命周期统一走这个接口。
 * 现在有 Poki（网页）和 Mock（本地预览 / 测试）；微信、抖音版以后照这个接口加 WechatPlatform / DouyinPlatform。
 */
export interface IPlatform {
    readonly name: string;
    init(): Promise<void>;
    /** 资源加载完、可以开始玩 */
    loadingFinished(): void;
    /** 玩家开始操作（发射）/ 停止操作（结算、菜单、商店） */
    gameplayStart(): void;
    gameplayStop(): void;
    /** 插屏广告：平台自己控制频率，可能直接返回 */
    showInterstitial(onStart: () => void): Promise<void>;
    /** 激励广告：看完返回 true，才发奖励 */
    showRewarded(onStart: () => void): Promise<boolean>;
}
