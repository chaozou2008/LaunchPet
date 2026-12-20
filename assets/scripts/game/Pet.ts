import { Node, tween, Vec3 } from 'cc';
import { PHYSICS } from '../config/balance';
import { blobShadow, loadModel, node3d, sphere, spawn } from './Art';

const MODEL_SCALE = PHYSICS.radius * 2;   // 模型最长边 1 米 → 放大到碰撞直径

/** 主角表现：节点位置 = 物理球心；模型挂在子节点上做旋转和挤压拉伸；地面上有一块跟随的接触阴影。 */
export class Pet {
    readonly root: Node;
    private spin: Node;    // 绕 z 轴滚动
    private squash: Node;  // 挤压拉伸
    private shadow: Node;
    private angle = 0;
    private rocket: Node | null = null;
    private glider: Node | null = null;
    private gliderOpen = false;

    constructor(parent: Node) {
        this.shadow = blobShadow(parent, MODEL_SCALE * 1.1);
        this.root = node3d('Pet', parent);
        this.spin = node3d('Spin', this.root);
        this.squash = node3d('Squash', this.spin);
        const placeholder = sphere(this.squash, PHYSICS.radius, '#ff9a3c');
        void this.setModel('pet_hamster', placeholder);
        void this.loadGear();
    }

    /** 火箭背包（解锁后一直背着）和滑翔伞（滑翔时打开）。挂在 root 上，不跟着滚动 */
    private async loadGear() {
        const [r, g] = await Promise.all([loadModel('rocket'), loadModel('glider')]);
        if (r) {
            this.rocket = node3d('RocketPack', this.root);
            spawn(r, this.rocket, 2).setScale(0.8, 0.8, 0.8);
            this.rocket.setPosition(-0.45, -0.25, -0.35);
            this.rocket.active = false;
        }
        if (g) {
            this.glider = node3d('Glider', this.root);
            spawn(g, this.glider, 2).setScale(1.3, 1.3, 1.3);
            this.glider.setPosition(0, 0.45, -0.1);
            this.glider.setScale(0, 0, 0);
        }
    }

    setRocket(on: boolean) { if (this.rocket) this.rocket.active = on; }

    /** 火箭喷口的世界坐标（尾焰粒子从这里出来） */
    nozzle(out: Vec3): Vec3 {
        const p = this.root.position;
        return out.set(p.x - 1.05, p.y - 0.25, p.z);
    }

    showGlider(on: boolean) {
        if (!this.glider || on === this.gliderOpen) return;
        this.gliderOpen = on;
        tween(this.glider).stop();
        tween(this.glider).to(on ? 0.22 : 0.15, { scale: on ? Vec3.ONE : Vec3.ZERO }, { easing: on ? 'backOut' : 'quadIn' }).start();
    }

    /** 当前模型名（换宠物时比较用） */
    current = '';

    async setModel(name: string, placeholder?: Node) {
        if (name === this.current) return;
        this.current = name;
        const p = await loadModel(name);
        if (name !== this.current) return;   // 加载期间又换了别的
        if (!p || !this.root.isValid) return;
        placeholder?.destroy();
        this.squash.removeAllChildren();
        const m = spawn(p, this.squash, 2);
        m.setScale(MODEL_SCALE, MODEL_SCALE, MODEL_SCALE);
        m.setPosition(0, -PHYSICS.radius, 0);   // 模型原点在底部中心，下移半径让球心对齐
    }

    setPosition(x: number, y: number) {
        this.root.setPosition(x, y, 0);
        // 离地越高，阴影越小
        const h = Math.max(0, y - PHYSICS.radius);
        const s = MODEL_SCALE * 1.1 * Math.max(0.35, 1 - h * 0.06);
        this.shadow.setPosition(x, 0.03, 0);
        this.shadow.setScale(s, s, 1);
    }

    resetPose() {
        this.angle = 0;
        this.spin.setRotationFromEuler(0, 0, 0);
        this.squash.setScale(Vec3.ONE);
    }

    /** 飞行中按水平速度滚动（无滑动滚动：角速度 = v / r） */
    roll(vx: number, dt: number, uprightTilt: number | null = null) {
        if (uprightTilt === null) {
            this.angle -= (vx / PHYSICS.radius) * dt * 180 / Math.PI;
        } else {
            // 滑翔 / 火箭时保持正面朝上，只按飞行方向轻微倾斜
            const target = Math.round(this.angle / 360) * 360 + uprightTilt;
            this.angle += (target - this.angle) * Math.min(1, dt * 10);
        }
        this.spin.setRotationFromEuler(0, 0, this.angle);
    }

    /** 停下后翻回正面（滚动会停在任意角度） */
    settle() {
        const target = Math.round(this.angle / 360) * 360;
        const o = { a: this.angle };
        tween(o).to(0.35, { a: target }, {
            easing: 'backOut',
            onUpdate: () => { this.angle = o.a; this.spin.setRotationFromEuler(0, 0, o.a); },
        }).start();
    }

    /** 落地挤压再回弹，力度随冲击速度 */
    bounce(impact: number) {
        const k = Math.min(0.35, impact * 0.02);
        tween(this.squash).stop();
        this.squash.setScale(1 + k, 1 - k, 1 + k);
        tween(this.squash).to(0.18, { scale: Vec3.ONE }, { easing: 'backOut' }).start();
    }
}
