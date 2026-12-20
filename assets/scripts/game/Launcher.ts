import { Node, tween, Vec3 } from 'cc';
import { LAUNCH, PHYSICS } from '../config/balance';
import { blobShadow, box, cylinder, loadModel, node3d, sphere, spawn } from './Art';

/** 弹弓：按住时角度在 minAngle–maxAngle 之间来回摆动，显示瞄准虚线；松开时给出发射角度。 */
export class Launcher {
    readonly root: Node;
    private dots: Node[] = [];
    private aimRoot: Node;
    private t = 0;
    angle = 45;

    constructor(parent: Node) {
        this.root = node3d('Slingshot', parent);
        // 模型底下带一个草堆（原点在草堆底部），整体下沉把草堆埋进地面，皮兜正好在 pouch 高度
        this.root.setPosition(LAUNCH.pouch.x, LAUNCH.slingshotSink, -0.45);
        const k = LAUNCH.slingshotScale;
        this.root.setScale(k, k, k);
        blobShadow(this.root, 1.2).setPosition(0, 0.02, 0);
        const placeholder = this.buildPlaceholder();
        void loadModel('slingshot').then((p) => {
            if (!p || !this.root.isValid) return;
            placeholder.destroy();
            spawn(p, this.root);
        });

        this.aimRoot = node3d('Aim', parent);
        this.aimRoot.setPosition(LAUNCH.pouch.x, LAUNCH.pouch.y, 0.3);
        for (let i = 0; i < 14; i++) {
            const d = sphere(this.aimRoot, 0.16 - i * 0.007, '#ffffff', 1.5);
            this.dots.push(d);
        }
        this.showAim(false);
    }

    private buildPlaceholder(): Node {
        const n = node3d('placeholder', this.root);
        cylinder(n, 0.12, 0.15, 1.0, '#a8612e').setPosition(0, 0.5, 0);
        for (const s of [-1, 1]) {
            const arm = cylinder(n, 0.09, 0.1, 0.8, '#a8612e');
            arm.setPosition(s * 0.22, 1.32, 0);
            arm.setRotationFromEuler(0, 0, -s * 28);
        }
        box(n, 0.3, 0.12, 0.1, '#6b3a1c').setPosition(0, 1.5, -0.12);
        return n;
    }

    showAim(on: boolean) { this.aimRoot.active = on; }

    beginCharge() {
        this.t = 0;
        this.angle = LAUNCH.minAngle;
        this.showAim(true);
    }

    /** 按住时调用：更新摆动角度和虚线，返回主角应该在的位置（被往后拉） */
    updateCharge(dt: number, out: Vec3): Vec3 {
        this.t += dt;
        // 从 minAngle 开始，用余弦做来回摆动：到两端时放慢，方便掐时机
        const phase = (1 - Math.cos((this.t / LAUNCH.swingPeriod) * Math.PI * 2)) / 2;
        this.angle = LAUNCH.minAngle + (LAUNCH.maxAngle - LAUNCH.minAngle) * phase;
        const a = this.angle * Math.PI / 180;
        const dx = Math.cos(a), dy = Math.sin(a);
        // 预测弹道（不计阻力的抛物线），像概念图里的虚线弧
        const v = LAUNCH.baseSpeed;
        this.dots.forEach((d, i) => {
            const t = 0.04 + i * 0.03;   // 每个点约 1 米，显示前 13 米左右的弹道
            d.setPosition(dx * v * t, dy * v * t - 0.5 * PHYSICS.gravity * t * t, 0);
        });
        const pull = Math.min(1, this.t * 4) * LAUNCH.pullBack;
        return out.set(LAUNCH.pouch.x - dx * pull, LAUNCH.pouch.y - dy * pull, 0);
    }

    release() {
        this.showAim(false);
        // 发射后弹弓晃一下
        tween(this.root).stop();
        const k = LAUNCH.slingshotScale;
        this.root.setScale(k, k, k);
        tween(this.root)
            .to(0.06, { scale: new Vec3(k * 1.08, k * 0.92, k) })
            .to(0.25, { scale: new Vec3(k, k, k) }, { easing: 'elasticOut' })
            .start();
    }
}
