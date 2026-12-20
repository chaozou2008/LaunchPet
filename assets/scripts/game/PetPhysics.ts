import { PHYSICS, UPGRADE_FX } from '../config/balance';
import { RunStats } from './Stats';

/**
 * 主角单体物理：重力、二次空气阻力、地面弹跳和滚动摩擦，外加滑翔 / 火箭能力和道具冲量。
 * 纯逻辑，不依赖引擎，方便模拟和测试。
 */
export class PetPhysics {
    x = 0;
    y = 0;
    vx = 0;
    vy = 0;
    /** 上一步结束时的位置（道具用线段检测，高速时不会穿过去） */
    px = 0;
    py = 0;
    groundY = 0;
    rolling = false;
    stopped = true;
    bouncedThisStep = false;
    lastImpact = 0;

    drag = PHYSICS.drag;
    rollFriction = PHYSICS.rollFriction;
    bounceFriction = PHYSICS.bounceFriction;
    restitution = PHYSICS.restitution;
    /** 按住时为 true：有火箭燃料就推进，否则有滑翔时间就滑翔 */
    holding = false;
    gliderLeft = 0;
    fuelLeft = 0;
    gliding = false;
    thrusting = false;

    private acc = 0;
    /** 每个固定步之后调用（检测道具） */
    onStep: ((ph: PetPhysics) => void) | null = null;

    applyStats(s: RunStats) {
        this.drag = s.drag;
        this.restitution = s.restitution;
        this.gliderLeft = s.gliderTime;
        this.fuelLeft = s.rocketFuel;
    }

    reset(x: number, y: number) {
        this.x = this.px = x; this.y = this.py = y; this.vx = 0; this.vy = 0;
        this.rolling = false; this.stopped = true; this.acc = 0;
        this.holding = false; this.gliding = false; this.thrusting = false;
    }

    launch(speed: number, angleDeg: number) {
        const a = angleDeg * Math.PI / 180;
        this.vx = speed * Math.cos(a);
        this.vy = speed * Math.sin(a);
        this.rolling = false;
        this.stopped = false;
    }

    get speed() { return Math.hypot(this.vx, this.vy); }

    /** 道具：从上面踩到弹跳物，向上弹起 */
    padBounce(top: number, minVy: number, keepVx: number) {
        this.y = top + PHYSICS.radius;
        this.vy = Math.max(Math.abs(this.vy) * 0.9, minVy);
        this.vx *= keepVx;
        this.rolling = false;
    }

    /** 道具：加速环 */
    boost(addVx: number, maxVx: number, liftVy: number) {
        this.vx = Math.min(maxVx, this.vx + addVx);
        this.vy = Math.max(this.vy, liftVy);
    }

    /** 道具：撞到障碍 */
    hitObstacle(keepVx: number, keepVy: number) {
        this.vx *= keepVx;
        this.vy = Math.abs(this.vy) * keepVy + 2;
    }

    /** 用固定步长推进，返回这一帧是否有落地弹跳 */
    update(dt: number): boolean {
        if (this.stopped) return false;
        let bounced = false;
        this.acc += Math.min(dt, 0.1);
        while (this.acc >= PHYSICS.fixedStep && !this.stopped) {
            this.acc -= PHYSICS.fixedStep;
            this.px = this.x; this.py = this.y;
            this.step(PHYSICS.fixedStep);
            bounced = bounced || this.bouncedThisStep;
            this.onStep?.(this);
        }
        return bounced;
    }

    private step(dt: number) {
        const P = PHYSICS;
        this.bouncedThisStep = false;
        const airborne = !this.rolling;
        this.thrusting = this.holding && airborne && this.fuelLeft > 0;
        this.gliding = this.holding && airborne && !this.thrusting && this.gliderLeft > 0 && this.vy < 0;

        const v = this.speed;
        this.vx -= this.drag * v * this.vx * dt;
        if (airborne) {
            let g = P.gravity;
            if (this.thrusting) {
                // 火箭：沿速度方向推进，并抬一点头
                const a = UPGRADE_FX.rocketThrust;
                const k = v > 0.1 ? 1 / v : 0;
                this.vx += a * 0.85 * (v > 0.1 ? this.vx * k : 1) * dt;
                this.vy += a * 0.55 * dt;
                this.fuelLeft = Math.max(0, this.fuelLeft - dt);
            }
            if (this.gliding) {
                g *= 0.25;
                this.gliderLeft = Math.max(0, this.gliderLeft - dt);
            }
            this.vy -= (g + this.drag * v * this.vy) * dt;
            if (this.gliding) this.vy = Math.max(this.vy, -UPGRADE_FX.gliderFall);
        }
        this.x += this.vx * dt;
        this.y += this.vy * dt;

        const floor = this.groundY + P.radius;
        if (this.y <= floor) {
            this.y = floor;
            if (!this.rolling && -this.vy > P.rollThreshold) {
                this.lastImpact = -this.vy;
                this.vy = -this.vy * this.restitution;
                this.vx *= this.bounceFriction;
                this.bouncedThisStep = true;
            } else {
                this.rolling = true;
                this.vy = 0;
                this.vx = Math.max(0, this.vx - this.rollFriction * dt);
                if (this.vx < P.stopSpeed) {
                    this.vx = 0;
                    this.stopped = true;
                }
            }
        } else if (this.rolling && this.y > floor + 0.05) {
            this.rolling = false;   // 被弹跳物弹起后重新进入飞行
        }
    }
}
