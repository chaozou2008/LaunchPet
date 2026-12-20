/** 游戏状态：Menu → Aim → Charging → Flight → Result → (Shop) → Aim … */
export enum GameState {
    Menu = 'menu',          // 开始界面
    Aim = 'aim',            // 等待玩家按下
    Charging = 'charging',  // 按住中：角度来回摆动
    Flight = 'flight',      // 飞行 / 弹跳 / 滚动（按住可用滑翔 / 火箭）
    Result = 'result',      // 结算面板
    Shop = 'shop',          // 升级商店
}
