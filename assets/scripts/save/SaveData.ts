import { sys } from 'cc';
import { MapId, MAPS, PETS, UpgradeId, UPGRADES } from '../config/balance';

const KEY = 'launchpet.save.v1';
const OLD_BEST_KEY = 'launchpet.best';   // 阶段 1 只存了最佳距离

export interface SaveShape {
    coins: number;
    best: number;
    runs: number;
    levels: Record<UpgradeId, number>;
    pet: string;        // 当前宠物
    pets: string[];     // 已拥有的宠物
    map: MapId;         // 当前地图
}

function fresh(): SaveShape {
    const levels = {} as Record<UpgradeId, number>;
    for (const u of UPGRADES) levels[u.id] = 0;
    return { coins: 0, best: 0, runs: 0, levels, pet: 'pet_hamster', pets: ['pet_hamster'], map: 'meadow' };
}

/** 存档：sys.localStorage + JSON，所有读写都包 try/catch（隐私模式、存储被禁用时游戏照常运行，只是不保存） */
export const Save = {
    data: fresh(),

    load() {
        const d = fresh();
        try {
            const raw = sys.localStorage.getItem(KEY);
            if (raw) {
                const o = JSON.parse(raw);
                d.coins = Math.max(0, Number(o.coins) || 0);
                d.best = Math.max(0, Number(o.best) || 0);
                d.runs = Math.max(0, Number(o.runs) || 0);
                for (const u of UPGRADES) d.levels[u.id] = Math.min(u.max, Math.max(0, Number(o.levels?.[u.id]) || 0));
                const valid = new Set(PETS.map((p) => p.id));
                if (Array.isArray(o.pets)) d.pets = Array.from(new Set(['pet_hamster', ...o.pets.filter((x: string) => valid.has(x))]));
                if (typeof o.pet === 'string' && d.pets.indexOf(o.pet) >= 0) d.pet = o.pet;
                if (o.map in MAPS && d.best >= MAPS[o.map as MapId].unlock) d.map = o.map;
            } else {
                d.best = Number(sys.localStorage.getItem(OLD_BEST_KEY)) || 0;
            }
        } catch { /* 用默认存档 */ }
        this.data = d;
    },

    save() {
        try { sys.localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* 忽略 */ }
    },

    reset() {
        this.data = fresh();
        this.save();
    },
};
