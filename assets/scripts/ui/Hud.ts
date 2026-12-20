import { Color, Graphics, Label, Node, resources, Sprite, SpriteFrame, tween, UITransform, Vec3 } from 'cc';
import { Sfx } from '../audio/Sfx';
import { label, mk, pin, setText } from './UiFactory';
import { button, SKIN } from './Widgets';

const CREAM = '#fff4dc';
const CREAM_EDGE = '#e7bf86';
const BROWN = '#5a3416';

/** 奶油色圆角胶囊面板（概念图里 Best / 金币的样式），用 Graphics 画，不需要贴图 */
function pill(parent: Node, w: number, h: number): Node {
    const n = mk('pill', parent, w, h);
    const g = n.addComponent(Graphics);
    const r = h / 2;
    g.fillColor = new Color(0, 0, 0, 50);           // 底部投影
    g.roundRect(-w / 2, -h / 2 - 5, w, h, r);
    g.fill();
    g.fillColor = new Color().fromHEX(CREAM_EDGE);
    g.roundRect(-w / 2, -h / 2, w, h, r);
    g.fill();
    g.fillColor = new Color().fromHEX(CREAM);
    g.roundRect(-w / 2 + 4, -h / 2 + 6, w - 8, h - 9, r - 4);
    g.fill();
    return n;
}

/** 阶段 1 的 HUD：距离、最佳纪录、金币（阶段 2 生效）、操作提示、结算文字。 */
export class Hud {
    readonly root: Node;
    private dist: Label;
    private best: Label;
    private coins: Label;
    private hint: Label;
    private result: Label;
    private resultSub: Label;
    private pops: { lb: Label; t: number }[] = [];
    private soundBtn: Node;

    constructor(canvas: Node, w: number, h: number) {
        this.root = mk('Hud', canvas, w, h);
        pin(this.root, { top: 0, bottom: 0, left: 0, right: 0 });

        this.dist = label(this.root, '0 m', 64, '#ffffff', { align: 'left', outline: BROWN, outlineWidth: 7 });
        pin(this.dist.node, { top: 22, left: 34 });

        const bestPill = pill(this.root, 250, 64);
        pin(bestPill, { top: 24, right: 30 });
        this.best = label(bestPill, 'Best: 0 m', 32, BROWN, { outlineWidth: 0 });

        const coinPill = pill(this.root, 200, 64);
        pin(coinPill, { top: 100, right: 30 });
        this.coins = label(coinPill, '0', 34, BROWN, { outlineWidth: 0 });
        this.coins.node.setPosition(22, 0, 0);
        const icon = mk('coinIcon', coinPill, 74, 74);
        icon.setPosition(-70, 2, 0);
        const sp = icon.addComponent(Sprite);
        sp.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('textures/sprites/coin_0/spriteFrame', SpriteFrame, (err, f) => { if (!err) sp.spriteFrame = f; });

        this.hint = label(this.root, 'HOLD TO AIM', 58, '#ffe9a8', { outline: BROWN, outlineWidth: 8 });
        pin(this.hint.node, { bottom: 54, hcenter: 0 });

        this.result = label(this.root, '', 120, '#ffffff', { outline: BROWN, outlineWidth: 10 });
        pin(this.result.node, { vcenter: 70, hcenter: 0 });
        this.resultSub = label(this.root, '', 46, '#ffd43b', { outline: BROWN, outlineWidth: 6 });
        pin(this.resultSub.node, { vcenter: -30, hcenter: 0 });
        this.showResult(false);

        // 声音开关（只在开始 / 结算 / 商店界面显示，不和"按住瞄准"冲突）
        const sb = button(this.root, Sfx.muted ? 'OFF' : 'ON', 120, 64, SKIN.orange, () => {
            sb.label.string = Sfx.toggleMute() ? 'OFF' : 'ON';
        });
        pin(sb.node, { bottom: 26, left: 30 });
        const note = label(sb.node, '♪', 30, '#ffffff', { outline: '#3a2a12', outlineWidth: 3 });
        note.node.setPosition(-38, 3, 0);
        sb.label.node.setPosition(14, 3, 0);
        sb.label.fontSize = 26;
        this.soundBtn = sb.node;

        // 金币飘字对象池
        for (let i = 0; i < 14; i++) {
            const lb = label(this.root, '+1', 34, '#ffe066', { outline: '#7a4a00', outlineWidth: 4 });
            lb.node.active = false;
            this.pops.push({ lb, t: 0 });
        }
    }

    setSoundButton(on: boolean) { this.soundBtn.active = on; }

    /** 在 UI 坐标 pos 处飘出一段文字（向上飘、淡出） */
    popText(x: number, y: number, text: string, color = '#ffe066') {
        const p = this.pops.find((q) => q.t <= 0) ?? this.pops[0];
        p.t = 0.7;
        p.lb.string = text;
        p.lb.color = new Color().fromHEX(color);
        p.lb.node.active = true;
        p.lb.node.setPosition(x, y, 0);
        p.lb.node.setScale(0.6, 0.6, 1);
    }

    update(dt: number) {
        for (const p of this.pops) {
            if (p.t <= 0) continue;
            p.t -= dt;
            const n = p.lb.node;
            const k = 1 - p.t / 0.7;
            n.setPosition(n.position.x, n.position.y + 90 * dt, 0);
            const s = k < 0.2 ? 0.6 + k * 3 : 1.2 - (k - 0.2) * 0.4;
            n.setScale(s, s, 1);
            const c = p.lb.color.clone();
            c.a = Math.round(255 * Math.min(1, (p.t / 0.7) * 2));
            p.lb.color = c;
            if (p.t <= 0) n.active = false;
        }
    }

    setDistance(m: number) { setText(this.dist, `${Math.floor(m)} m`); }
    setBest(m: number) { this.best.string = `Best: ${Math.floor(m)} m`; }
    setCoins(n: number) { this.coins.string = `${n}`; }

    setHint(text: string) {
        this.hint.string = text;
        this.hint.node.active = !!text;
        if (text) {
            tween(this.hint.node).stop();
            this.hint.node.setScale(Vec3.ONE);
            tween(this.hint.node).repeatForever(
                tween(this.hint.node).to(0.55, { scale: new Vec3(1.07, 1.07, 1) }).to(0.55, { scale: Vec3.ONE }),
            ).start();
        }
    }

    showResult(on: boolean, meters = 0, newBest = false) {
        this.result.node.active = on;
        this.resultSub.node.active = on;
        if (!on) return;
        this.result.string = `${Math.floor(meters)} m`;
        this.resultSub.string = newBest ? 'NEW RECORD!' : '';
        this.result.node.setScale(0.3, 0.3, 1);
        tween(this.result.node).to(0.35, { scale: Vec3.ONE }, { easing: 'backOut' }).start();
    }
}

export const _keep = UITransform;
