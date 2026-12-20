import { Node, Prefab, tween, Vec3 } from 'cc';
import { FIRST_SEGMENT, ItemKind, PHYSICS, PICKUPS, SEGMENT_LENGTH, SegmentItem, SEGMENTS } from '../config/balance';
import { blobShadow, loadModel, node3d, spawn } from './Art';
import { PetPhysics } from './PetPhysics';

interface Item {
    kind: ItemKind;
    x: number;
    y: number;
    node: Node;
    used: boolean;
}

export interface CourseEvent { kind: ItemKind; x: number; y: number }

const MODEL: Partial<Record<ItemKind, string>> = {
    mushroom: 'mushroom_pad', trampoline: 'trampoline', ring: 'boost_ring', rock: 'rock', cactus: 'cactus',
    coin: 'coin_lite',   // 低面数 3D 金币（约 550 面），绕竖轴真实自转
};
const COIN_MODEL_SIZE = 0.8;   // coin_lite 模型直径
const AHEAD = 160;    // 提前生成到主角前方多少米
const BEHIND = 30;    // 落后多少米回收

/** 简单可复现的随机数（每局一个种子） */
function rng(seed: number) {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * 跑道上的道具：每 50 米一段，从 SEGMENTS 里随机挑（按距离解锁更难的片段），对象池复用。
 * 碰撞在物理的每个固定步里检测（PetPhysics.onStep），结果放进 events 给表现层（特效、金币计数）。
 */
export class Course {
    readonly root: Node;
    readonly events: CourseEvent[] = [];
    magnet = 1;
    private items: Item[] = [];
    private pool = new Map<ItemKind, Node[]>();
    private prefabs = new Map<ItemKind, Prefab | null>();
    private nextSeg = FIRST_SEGMENT;
    private lastPick = -1;
    private rand = rng(1);
    private t = 0;

    constructor(parent: Node) {
        this.root = node3d('Course', parent);
    }

    async load() {
        await Promise.all((Object.keys(MODEL) as ItemKind[]).map(async (k) => this.prefabs.set(k, await loadModel(MODEL[k]!))));
    }

    /** 新的一局：回收全部道具，按种子重新生成 */
    reset(seed: number) {
        for (const it of this.items) this.release(it);
        this.items.length = 0;
        this.events.length = 0;
        this.rand = rng(seed);
        this.nextSeg = FIRST_SEGMENT;
        this.lastPick = -1;
        this.update(0);
    }

    /** 每帧：在前方生成新片段，回收身后的道具，金币旋转 */
    /** 飞行中为 true：磁铁范围 2.4 倍内的金币会飞向主角 */
    attract = false;

    update(petX: number, dt = 0, petY = 0) {
        while (this.nextSeg < petX + AHEAD) {
            this.spawnSegment(this.nextSeg);
            this.nextSeg += SEGMENT_LENGTH;
        }
        for (let i = this.items.length - 1; i >= 0; i--) {
            const it = this.items[i];
            if (it.x < petX - BEHIND) {
                this.release(it);
                this.items.splice(i, 1);
            }
        }
        this.t += dt;
        // 金币：绕竖轴连续自转（每个金币相位错开），轻微上下浮动
        for (const it of this.items) {
            if (it.kind !== 'coin' || it.used) continue;
            if (this.attract) {
                const dx = petX - it.x, dy = petY - it.y;
                const d = Math.hypot(dx, dy);
                if (d < this.magnet * 2.4 && d > 0.01) {
                    const step = Math.min(d, (8 + 30 * (1 - d / (this.magnet * 2.4))) * dt);
                    it.x += dx / d * step;
                    it.y += dy / d * step;
                }
            }
            it.node.setRotationFromEuler(0, this.t * 220 + it.x * 25, 0);
            it.node.setPosition(it.x, it.y + Math.sin(this.t * 2 + it.x) * 0.08, 0);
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
        const node = this.take(kind);
        if (!node) return;
        node.active = true;
        node.setScale(Vec3.ONE);
        if (kind === 'coin') node.setPosition(x, y, 0);
        else if (kind === 'ring') node.setPosition(x, y - PICKUPS.ring.scale * 0.83, -0.1);   // 模型原点在底部，环心约在 0.83 倍高处
        else node.setPosition(x, 0, kind === 'rock' || kind === 'cactus' ? -0.1 : -0.35);
        this.items.push({ kind, x, y, node, used: false });
    }

    private take(kind: ItemKind): Node | null {
        const list = this.pool.get(kind) ?? [];
        this.pool.set(kind, list);
        const n = list.pop();
        if (n) return n;
        return this.make(kind);
    }

    private release(it: Item) {
        tween(it.node).stop();
        it.node.active = false;
        this.pool.get(it.kind)!.push(it.node);
    }

    private make(kind: ItemKind): Node | null {
        const root = node3d(kind, this.root);
        const p = this.prefabs.get(kind);
        if (!p) return null;
        if (kind === 'coin') {
            const k = PICKUPS.coin.size / COIN_MODEL_SIZE;
            spawn(p, root, 1.5).setScale(k, k, k);
            return root;
        }
        const holder = node3d('model', root);
        const m = spawn(p, holder);
        const s = (PICKUPS as any)[kind].scale as number;
        m.setScale(s, s, s);
        if (kind === 'ring') holder.setRotationFromEuler(0, -62, 0);   // 环面朝向飞行方向，侧过来一点让镜头看得到环
        if (kind !== 'ring') blobShadow(root, s * 1.3).setPosition(0, 0.02, 0);
        return root;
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
                        this.squash(it, c.scale);
                        this.events.push({ kind: it.kind, x: it.x, y: c.top });
                    }
                    break;
                }
                case 'ring': {
                    const c = PICKUPS.ring;
                    if (Math.hypot(dx, ph.y - it.y) < c.radius) {
                        it.used = true;
                        ph.boost(c.boostVx, c.maxVx, c.liftVy);
                        tween(it.node).to(0.12, { scale: new Vec3(1.25, 1.25, 1.25) }).to(0.25, { scale: Vec3.ONE }).start();
                        this.events.push({ kind: 'ring', x: it.x, y: it.y });
                    }
                    break;
                }
                case 'rock': {
                    const c = PICKUPS.rock;
                    if (Math.hypot(dx, ph.y - c.radius) < c.radius + r) {
                        it.used = true;
                        ph.hitObstacle(c.slowVx, c.keepVy);
                        this.events.push({ kind: 'rock', x: it.x, y: c.radius });
                    }
                    break;
                }
                case 'cactus': {
                    const c = PICKUPS.cactus;
                    if (Math.abs(dx) < c.radius + r && ph.y - r < c.height) {
                        it.used = true;
                        ph.hitObstacle(c.slowVx, c.keepVy);
                        this.squash(it, c.scale);
                        this.events.push({ kind: 'cactus', x: it.x, y: c.height * 0.6 });
                    }
                    break;
                }
                case 'coin': {
                    if (Math.hypot(dx, ph.y - it.y) < this.magnet + r * 0.5) {
                        it.used = true;
                        it.node.active = false;
                        this.events.push({ kind: 'coin', x: it.x, y: it.y });
                    }
                    break;
                }
            }
        }
    }

    private squash(it: Item, _scale: number) {
        tween(it.node).stop();
        it.node.setScale(1.15, 0.75, 1.15);
        tween(it.node).to(0.3, { scale: Vec3.ONE }, { easing: 'elasticOut' }).start();
    }
}
