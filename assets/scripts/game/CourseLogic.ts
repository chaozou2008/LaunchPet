import { FIRST_SEGMENT, ItemKind, PHYSICS, PICKUPS, SEGMENT_LENGTH, SegmentItem, SEGMENTS } from '../config/balance';
import type { PetPhysics } from './PetPhysics';

// 跑道道具的纯逻辑（不依赖引擎）：片段生成、回收、金币磁吸、碰撞。
// 游戏里由 Course.ts 包一层做表现；tools/sim 里直接用它跑数值模拟，两边结果一致。

export interface LogicItem {
    kind: ItemKind;
    x: number;
    y: number;
    used: boolean;
    view?: any;   // 表现层挂的节点
}

export interface CourseEvent { kind: ItemKind; x: number; y: number }

const AHEAD = 160;    // 提前生成到主角前方多少米
const BEHIND = 30;    // 落后多少米回收

/** 简单可复现的随机数（每局一个种子） */
export function rng(seed: number) {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export class CourseLogic {
    readonly items: LogicItem[] = [];
    readonly events: CourseEvent[] = [];
    magnet = 1;
    /** 飞行中为 true：磁铁范围 2.4 倍内的金币会飞向主角 */
    attract = false;
    onAdd: ((it: LogicItem) => void) | null = null;
    onRemove: ((it: LogicItem) => void) | null = null;
    /** 碰到道具（表现层做挤压 / 隐藏金币等） */
    onHit: ((it: LogicItem) => void) | null = null;

    private nextSeg = FIRST_SEGMENT;
    private lastPick = -1;
    private rand = rng(1);

    reset(seed: number) {
        for (const it of this.items) this.onRemove?.(it);
        this.items.length = 0;
        this.events.length = 0;
        this.rand = rng(seed);
        this.nextSeg = FIRST_SEGMENT;
        this.lastPick = -1;
        this.update(0, 0, 0);
    }

    update(petX: number, dt: number, petY: number) {
        while (this.nextSeg < petX + AHEAD) {
            this.spawnSegment(this.nextSeg);
            this.nextSeg += SEGMENT_LENGTH;
        }
        for (let i = this.items.length - 1; i >= 0; i--) {
            const it = this.items[i];
            if (it.x < petX - BEHIND) {
                this.onRemove?.(it);
                this.items.splice(i, 1);
            }
        }
        if (!this.attract || dt <= 0) return;
        const R = this.magnet * 2.4;
        for (const it of this.items) {
            if (it.kind !== 'coin' || it.used) continue;
            const dx = petX - it.x, dy = petY - it.y;
            const d = Math.hypot(dx, dy);
            if (d < R && d > 0.01) {
                const step = Math.min(d, (8 + 30 * (1 - d / R)) * dt);
                it.x += dx / d * step;
                it.y += dy / d * step;
            }
        }
    }

    private spawnSegment(x0: number) {
        const options = SEGMENTS.map((s, i) => ({ s, i })).filter(({ s }) => s.minDistance <= x0);
        let pick = options[Math.floor(this.rand() * options.length)];
        if (pick.i === this.lastPick && options.length > 1) pick = options[(options.indexOf(pick) + 1) % options.length];
        this.lastPick = pick.i;
        for (const e of pick.s.items) this.expand(x0, e);
    }

    private expand(x0: number, e: SegmentItem) {
        if (e[0] === 'arc') {
            const [, x, y, n, w, h] = e;
            for (let i = 0; i < n; i++) {
                const t = n > 1 ? i / (n - 1) : 0.5;
                this.add('coin', x0 + x + t * w, y + 4 * h * t * (1 - t));
            }
        } else if (e[0] === 'line') {
            const [, x, y, n, gap] = e;
            for (let i = 0; i < n; i++) this.add('coin', x0 + x + i * gap, y);
        } else {
            this.add(e[0], x0 + e[1], e[2]);
        }
    }

    private add(kind: ItemKind, x: number, y: number) {
        const it: LogicItem = { kind, x, y, used: false };
        this.items.push(it);
        this.onAdd?.(it);
    }

    /** 物理每个固定步调用：检测碰撞并施加效果 */
    check(ph: PetPhysics) {
        const r = PHYSICS.radius;
        for (const it of this.items) {
            if (it.used) continue;
            const dx = ph.x - it.x;
            if (dx < -4 || dx > 4) continue;
            switch (it.kind) {
                case 'mushroom':
                case 'trampoline': {
                    const c = PICKUPS[it.kind];
                    const fromAbove = ph.vy < 0 && Math.abs(dx) < c.halfWidth && ph.y - r <= c.top && ph.py - r >= c.top - 0.8;
                    const rollingInto = ph.rolling && Math.abs(dx) < 0.8;
                    if (fromAbove || rollingInto) {
                        ph.padBounce(c.top, c.bounce, c.keepVx);
                        this.hit(it, c.top);
                    }
                    break;
                }
                case 'ring': {
                    const c = PICKUPS.ring;
                    if (Math.hypot(dx, ph.y - it.y) < c.radius) {
                        it.used = true;
                        ph.boost(c.boostVx, c.maxVx, c.liftVy);
                        this.hit(it, it.y);
                    }
                    break;
                }
                case 'rock': {
                    const c = PICKUPS.rock;
                    if (Math.hypot(dx, ph.y - c.radius) < c.radius + r) {
                        it.used = true;
                        ph.hitObstacle(c.slowVx, c.keepVy);
                        this.hit(it, c.radius);
                    }
                    break;
                }
                case 'cactus': {
                    const c = PICKUPS.cactus;
                    if (Math.abs(dx) < c.radius + r && ph.y - r < c.height) {
                        it.used = true;
                        ph.hitObstacle(c.slowVx, c.keepVy);
                        this.hit(it, c.height * 0.6);
                    }
                    break;
                }
                case 'coin': {
                    if (Math.hypot(dx, ph.y - it.y) < this.magnet + r * 0.5) {
                        it.used = true;
                        this.hit(it, it.y);
                    }
                    break;
                }
            }
        }
    }

    private hit(it: LogicItem, y: number) {
        this.events.push({ kind: it.kind, x: it.x, y });
        this.onHit?.(it);
    }
}
