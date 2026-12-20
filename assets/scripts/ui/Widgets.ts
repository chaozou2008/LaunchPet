import { Color, EventTouch, Graphics, Label, Node, tween, Vec3 } from 'cc';
import { Sfx } from '../audio/Sfx';
import { label, mk } from './UiFactory';

export const UI = {
    cream: '#fff4dc',
    creamEdge: '#e7bf86',
    brown: '#5a3416',
    green: '#5ccf4a', greenDark: '#2f8f2c',
    orange: '#ffa53a', orangeDark: '#c2661a',
    grey: '#c9c2b4', greyDark: '#8f887c',
    gold: '#ffd43b',
};

function hex(h: string, a = 255) { const c = new Color().fromHEX(h); c.a = a; return c; }

/** 圆角面板：底部投影 + 描边 + 奶油色填充 */
export function panel(parent: Node, w: number, h: number, fill = UI.cream, edge = UI.creamEdge, r = 28): Node {
    const n = mk('panel', parent, w, h);
    const g = n.addComponent(Graphics);
    g.fillColor = hex('#000000', 60);
    g.roundRect(-w / 2, -h / 2 - 8, w, h, r);
    g.fill();
    g.fillColor = hex(edge);
    g.roundRect(-w / 2, -h / 2, w, h, r);
    g.fill();
    g.fillColor = hex(fill);
    g.roundRect(-w / 2 + 6, -h / 2 + 8, w - 12, h - 14, r - 6);
    g.fill();
    return n;
}

/** 半透明遮罩：铺满屏幕，吞掉点击（不让点击穿透到弹弓） */
export function dim(parent: Node, w: number, h: number, alpha = 110): Node {
    const n = mk('dim', parent, w, h);
    const g = n.addComponent(Graphics);
    g.fillColor = hex('#1b2a3a', alpha);
    g.rect(-w / 2, -h / 2, w, h);
    g.fill();
    n.on(Node.EventType.TOUCH_START, (e: EventTouch) => { e.propagationStopped = true; });
    return n;
}

export interface ButtonSkin { fill: string; edge: string; text?: string }
export const SKIN = {
    green: { fill: UI.green, edge: UI.greenDark },
    orange: { fill: UI.orange, edge: UI.orangeDark },
    grey: { fill: UI.grey, edge: UI.greyDark },
};

/** 胶囊按钮：按下缩小、松开回弹再触发 */
export function button(parent: Node, text: string, w: number, h: number, skin: ButtonSkin, onClick: () => void): { node: Node; label: Label; setSkin: (s: ButtonSkin) => void } {
    const n = mk('button', parent, w, h);
    const g = n.addComponent(Graphics);
    const draw = (s: ButtonSkin) => {
        g.clear();
        const r = h / 2;
        g.fillColor = hex('#000000', 55);
        g.roundRect(-w / 2, -h / 2 - 7, w, h, r);
        g.fill();
        g.fillColor = hex(s.edge);
        g.roundRect(-w / 2, -h / 2, w, h, r);
        g.fill();
        g.fillColor = hex(s.fill);
        g.roundRect(-w / 2 + 5, -h / 2 + 9, w - 10, h - 14, r - 5);
        g.fill();
        g.fillColor = hex('#ffffff', 70);   // 顶部高光
        g.roundRect(-w / 2 + 16, h / 2 - h * 0.36, w - 32, h * 0.2, h * 0.1);
        g.fill();
    };
    draw(skin);
    const lb = label(n, text, Math.round(h * 0.42), skin.text ?? '#ffffff', { outline: '#3a2a12', outlineWidth: 4 });
    lb.node.setPosition(0, 3, 0);
    const down = new Vec3(0.93, 0.93, 1);
    n.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
        e.propagationStopped = true;
        tween(n).stop();
        tween(n).to(0.06, { scale: down }).start();
    });
    n.on(Node.EventType.TOUCH_END, (e: EventTouch) => {
        e.propagationStopped = true;
        tween(n).stop();
        tween(n).to(0.12, { scale: Vec3.ONE }, { easing: 'backOut' }).start();
        Sfx.unlock();
        Sfx.play('click', 0.7);
        onClick();
    });
    n.on(Node.EventType.TOUCH_CANCEL, () => { tween(n).stop(); tween(n).to(0.1, { scale: Vec3.ONE }).start(); });
    return { node: n, label: lb, setSkin: draw };
}

/** 弹出动画 */
export function popIn(n: Node) {
    n.setScale(0.6, 0.6, 1);
    tween(n).to(0.28, { scale: Vec3.ONE }, { easing: 'backOut' }).start();
}
