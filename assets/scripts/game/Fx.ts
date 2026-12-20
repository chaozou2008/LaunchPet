import { Color, Graphics, Material, Node, Texture2D, UITransform, Vec4, view } from 'cc';
import { flatMat, linear, node3d, quad, unlitMat } from './Art';
import { mk } from '../ui/UiFactory';

const RAINBOW = ['#ff6b6b', '#ffa94d', '#ffe066', '#69db7c', '#4dabf7', '#b197fc'];
const STRIPE = 0.12;      // 每条彩虹的宽度（米）
const TRAIL_LIFE = 0.55;

interface Seg { node: Node; life: number }

/** 彩虹拖尾：每帧沿飞行方向铺 6 条平行的彩色带，逐渐变细消失 */
export class Trail {
    private pool: Seg[][] = [];
    private next = 0;
    private lastX = NaN;
    private lastY = NaN;

    constructor(parent: Node) {
        const root = node3d('Trail', parent);
        const mats = RAINBOW.map((c) => flatMat(c, 0.92));
        for (let i = 0; i < 48; i++) {
            this.pool.push(mats.map((m) => {
                const n = quad(root, m);
                n.active = false;
                return { node: n, life: 0 };
            }));
        }
    }

    reset() {
        this.lastX = NaN;
        for (const row of this.pool) for (const s of row) { s.node.active = false; s.life = 0; }
    }

    /** 飞行中每帧调用 */
    emit(x: number, y: number) {
        if (isNaN(this.lastX)) { this.lastX = x; this.lastY = y; return; }
        const dx = x - this.lastX, dy = y - this.lastY;
        const len = Math.hypot(dx, dy);
        if (len < 0.08) return;
        const ang = Math.atan2(dy, dx);
        const nx = -Math.sin(ang), ny = Math.cos(ang);
        const mx = (x + this.lastX) / 2, my = (y + this.lastY) / 2;
        const row = this.pool[this.next];
        this.next = (this.next + 1) % this.pool.length;
        row.forEach((s, k) => {
            const off = (2.5 - k) * STRIPE;   // 红色在最上面
            s.node.active = true;
            s.life = TRAIL_LIFE;
            s.node.setPosition(mx + nx * off, my + ny * off, -0.3);
            s.node.setRotationFromEuler(0, 0, ang * 180 / Math.PI);
            s.node.setScale(len * 1.15, STRIPE, 1);
        });
        this.lastX = x; this.lastY = y;
    }

    update(dt: number) {
        for (const row of this.pool) {
            for (const s of row) {
                if (s.life <= 0) continue;
                s.life -= dt;
                if (s.life <= 0) { s.node.active = false; continue; }
                const k = s.life / TRAIL_LIFE;
                const sc = s.node.scale;
                s.node.setScale(sc.x, STRIPE * k, 1);
            }
        }
    }
}

interface Puff { node: Node; mat: Material; life: number; max: number; vx: number; vy: number; size: number; r: number; g: number; b: number; a: number; grow: boolean }

/** 落地烟尘：柔边圆点向两侧散开、上升、变大、淡出 */
export class Dust {
    private puffs: Puff[] = [];
    private tint = new Vec4();

    constructor(parent: Node, dot: Texture2D | null) {
        if (!dot) return;
        const root = node3d('Dust', parent);
        for (let i = 0; i < 64; i++) {
            const mat = unlitMat(dot, true, new Vec4(1, 0.97, 0.9, 0));
            const n = quad(root, mat);
            n.active = false;
            this.puffs.push({ node: n, mat, life: 0, max: 1, vx: 0, vy: 0, size: 1, r: 1, g: 0.97, b: 0.9, a: 0.75, grow: true });
        }
    }

    burst(x: number, strength: number) {
        const n = Math.min(8, 3 + Math.floor(strength / 4));
        let made = 0;
        for (const p of this.puffs) {
            if (p.life > 0) continue;
            const side = made % 2 ? 1 : -1;
            p.life = p.max = 0.45 + Math.random() * 0.25;
            p.vx = side * (1 + Math.random() * 2.2) + strength * 0.05;
            p.vy = 0.6 + Math.random() * 1.2;
            p.size = 0.5 + Math.min(1, strength / 20) * 0.6 + Math.random() * 0.3;
            p.r = 1; p.g = 0.97; p.b = 0.9; p.a = 0.75; p.grow = true;
            p.node.active = true;
            p.node.setPosition(x + side * 0.3, 0.25, 0.4);
            if (++made >= n) break;
        }
    }

    /** 通用的彩色粒子：金币闪光（金色）、火箭尾焰（橙色）、撞击（白色）等。spread 为向四周散开的速度 */
    pop(x: number, y: number, n: number, hex: string, size = 0.5, spread = 3, life = 0.4, grow = false) {
        const c = linear(hex);
        let made = 0;
        for (const p of this.puffs) {
            if (p.life > 0) continue;
            const a = Math.random() * Math.PI * 2;
            const sp = spread * (0.4 + Math.random() * 0.6);
            p.life = p.max = life * (0.7 + Math.random() * 0.6);
            p.vx = Math.cos(a) * sp;
            p.vy = Math.sin(a) * sp;
            p.size = size * (0.7 + Math.random() * 0.6);
            p.r = c.x; p.g = c.y; p.b = c.z; p.a = 0.95; p.grow = grow;
            p.node.active = true;
            p.node.setPosition(x, y, 0.5);
            if (++made >= n) break;
        }
    }

    update(dt: number) {
        for (const p of this.puffs) {
            if (p.life <= 0) continue;
            p.life -= dt;
            if (p.life <= 0) { p.node.active = false; continue; }
            const t = 1 - p.life / p.max;
            const pos = p.node.position;
            p.node.setPosition(pos.x + p.vx * dt, pos.y + p.vy * dt, pos.z);
            p.vx *= 0.94;
            const s = p.size * (p.grow ? 0.5 + t : 1.2 - t * 0.8);
            p.node.setScale(s, s, 1);
            this.tint.set(p.r, p.g, p.b, p.a * (1 - t));
            p.mat.setProperty('mainColor', this.tint);
        }
    }
}

interface Streak { x: number; y: number; len: number; speed: number; w: number }

/** 速度线：速度够快时，画面上下边缘出现向后飞掠的白色线条 */
export class SpeedLines {
    private g: Graphics;
    private streaks: Streak[] = [];
    private col = new Color(255, 255, 255, 0);

    constructor(canvas: Node) {
        const n = mk('SpeedLines', canvas);
        n.setSiblingIndex(0);   // 在 HUD 文字下面
        this.g = n.addComponent(Graphics);
        for (let i = 0; i < 16; i++) this.streaks.push(this.spawn(true));
    }

    private spawn(anywhere: boolean): Streak {
        const vis = view.getVisibleSize();
        const top = Math.random() < 0.5;
        // 只出现在画面上下各 30% 的区域，不挡主角
        const y = (top ? 1 : -1) * vis.height * (0.2 + Math.random() * 0.3);
        return {
            x: anywhere ? (Math.random() - 0.5) * vis.width : vis.width / 2 + Math.random() * 200,
            y, len: 120 + Math.random() * 260, speed: 2600 + Math.random() * 1800, w: 2 + Math.random() * 3,
        };
    }

    update(speed: number, dt: number) {
        const g = this.g;
        g.clear();
        const k = Math.max(0, Math.min(1, (speed - 16) / 14));
        if (k <= 0) return;
        const vis = view.getVisibleSize();
        for (let i = 0; i < this.streaks.length; i++) {
            const s = this.streaks[i];
            s.x -= s.speed * dt * (0.5 + k);
            if (s.x + s.len < -vis.width / 2) { this.streaks[i] = this.spawn(false); continue; }
            this.col.a = Math.round(150 * k);
            g.strokeColor = this.col;
            g.lineWidth = s.w;
            g.moveTo(s.x, s.y);
            g.lineTo(s.x + s.len, s.y);
            g.stroke();
        }
    }
}

export const _keep = [UITransform, linear];
