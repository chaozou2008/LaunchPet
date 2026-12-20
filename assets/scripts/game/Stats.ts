import { LAUNCH, PHYSICS, UPGRADE_FX as F, UpgradeId, UPGRADES } from '../config/balance';

/** 由升级等级算出本局的实际属性。纯函数，方便在模拟里复用。 */
export interface RunStats {
    speed: number;        // 发射初速度
    drag: number;         // 空气阻力系数
    restitution: number;  // 落地弹跳保留比例
    gliderTime: number;   // 0 = 未解锁
    rocketFuel: number;   // 0 = 未解锁
    magnet: number;       // 金币拾取半径
}

export function statsFor(levels: Record<UpgradeId, number>): RunStats {
    const lv = (id: UpgradeId) => levels[id] ?? 0;
    return {
        speed: LAUNCH.baseSpeed * (1 + F.powerPerLevel * lv('power')),
        drag: PHYSICS.drag * Math.max(0.2, 1 - F.aeroPerLevel * lv('aero')),
        restitution: Math.min(0.85, PHYSICS.restitution * (1 + F.bouncePerLevel * lv('bounce'))),
        gliderTime: lv('glider') > 0 ? F.gliderBase + F.gliderPerLevel * (lv('glider') - 1) : 0,
        rocketFuel: lv('rocket') > 0 ? F.rocketBase * (1 + F.rocketPerLevel * (lv('rocket') - 1)) : 0,
        magnet: F.magnetBase * (1 + F.magnetPerLevel * lv('magnet')),
    };
}

export function priceOf(id: UpgradeId, level: number): number {
    const u = UPGRADES.find((x) => x.id === id)!;
    return Math.round(u.base * Math.pow(u.growth, level));
}
