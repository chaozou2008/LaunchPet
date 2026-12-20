import { Node, Prefab, tween, Vec3 } from 'cc';
import { ItemKind, MapDef, PICKUPS } from '../config/balance';
import { blobShadow, loadModel, node3d, spawn } from './Art';
import { CourseEvent, CourseLogic, LogicItem } from './CourseLogic';
import { PetPhysics } from './PetPhysics';

export type { CourseEvent };

const MODEL: Partial<Record<ItemKind, string>> = {
    mushroom: 'mushroom_pad', trampoline: 'trampoline', ring: 'boost_ring', rock: 'rock', cactus: 'cactus',
    coin: 'coin_lite',   // 低面数 3D 金币（约 550 面），绕竖轴真实自转
};
const COIN_MODEL_SIZE = 0.8;   // coin_lite 模型直径

/**
 * 跑道道具的表现层：逻辑（生成、碰撞、磁吸）在 CourseLogic.ts（纯逻辑，数值模拟共用），
 * 这里负责模型对象池、摆放、金币自转、碰撞时的挤压动画。
 */
export class Course {
    readonly root: Node;
    readonly logic = new CourseLogic();
    private pool = new Map<ItemKind, Node[]>();
    private prefabs = new Map<ItemKind, Prefab | null>();
    private t = 0;

    get events(): CourseEvent[] { return this.logic.events; }
    get magnet() { return this.logic.magnet; }
    set magnet(v: number) { this.logic.magnet = v; }
    get attract() { return this.logic.attract; }
    set attract(v: boolean) { this.logic.attract = v; }

    constructor(parent: Node, private map: MapDef) {
        this.root = node3d('Course', parent);
        this.logic.onAdd = (it) => this.show(it);
        this.logic.onRemove = (it) => this.hide(it);
        this.logic.onHit = (it) => this.react(it);
    }

    async load() {
        await Promise.all((Object.keys(MODEL) as ItemKind[]).map(async (k) =>
            this.prefabs.set(k, await loadModel(this.map.models[k] ?? MODEL[k]!))));
    }

    reset(seed: number) { this.logic.reset(seed); }

    check(ph: PetPhysics) { this.logic.check(ph); }

    /** 每帧：逻辑更新 + 金币自转（每个金币相位错开）和轻微浮动 */
    update(petX: number, dt = 0, petY = 0) {
        this.logic.update(petX, dt, petY);
        this.t += dt;
        for (const it of this.logic.items) {
            if (it.kind !== 'coin' || it.used || !it.view) continue;
            const n = it.view as Node;
            n.setRotationFromEuler(0, this.t * 220 + it.x * 25, 0);
            n.setPosition(it.x, it.y + Math.sin(this.t * 2 + it.x) * 0.08, 0);
        }
    }

    private show(it: LogicItem) {
        const node = this.take(it.kind);
        if (!node) return;
        node.active = true;
        node.setScale(Vec3.ONE);
        if (it.kind === 'coin') node.setPosition(it.x, it.y, 0);
        else if (it.kind === 'ring') node.setPosition(it.x, it.y - PICKUPS.ring.scale * 0.83, -0.1);   // 模型原点在底部，环心约在 0.83 倍高处
        else node.setPosition(it.x, 0, it.kind === 'rock' || it.kind === 'cactus' ? -0.1 : -0.35);
        it.view = node;
    }

    private hide(it: LogicItem) {
        const n = it.view as Node | undefined;
        if (!n) return;
        tween(n).stop();
        n.active = false;
        this.pool.get(it.kind)!.push(n);
        it.view = undefined;
    }

    private react(it: LogicItem) {
        const n = it.view as Node | undefined;
        if (!n) return;
        switch (it.kind) {
            case 'coin':
                n.active = false;
                break;
            case 'ring':
                tween(n).stop();
                tween(n).to(0.12, { scale: new Vec3(1.25, 1.25, 1.25) }).to(0.25, { scale: Vec3.ONE }).start();
                break;
            case 'rock':
                break;
            default:   // 蘑菇 / 蹦床 / 仙人掌：挤压回弹
                tween(n).stop();
                n.setScale(1.15, 0.75, 1.15);
                tween(n).to(0.3, { scale: Vec3.ONE }, { easing: 'elasticOut' }).start();
        }
    }

    private take(kind: ItemKind): Node | null {
        const list = this.pool.get(kind) ?? [];
        this.pool.set(kind, list);
        return list.pop() ?? this.make(kind);
    }

    private make(kind: ItemKind): Node | null {
        const p = this.prefabs.get(kind);
        if (!p) return null;
        const root = node3d(kind, this.root);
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
}
