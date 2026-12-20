import { Color, HorizontalTextAlignment, Label, Layers, Node, UITransform, Widget } from 'cc';

// 用代码创建界面元素（不用场景和预制体）。所有 UI 节点放在 UI_2D 层，由 UI 相机渲染。

export function mk(name: string, parent?: Node | null, w = 0, h = 0): Node {
    const n = new Node(name);
    n.layer = Layers.Enum.UI_2D;
    n.addComponent(UITransform).setContentSize(w, h);
    if (parent) parent.addChild(n);
    return n;
}

export interface LabelOpts {
    bold?: boolean;
    outline?: string;
    outlineWidth?: number;
    align?: 'left' | 'center' | 'right';
}

export function label(parent: Node, text: string, fontSize: number, color = '#ffffff', o: LabelOpts = {}): Label {
    const n = mk('label', parent);
    const lb = n.addComponent(Label);
    lb.string = text;
    lb.fontSize = fontSize;
    lb.lineHeight = Math.round(fontSize * 1.25);
    lb.color = new Color().fromHEX(color);
    lb.isBold = o.bold ?? true;
    // 粗圆的系统字体（不额外下载字体文件）；Windows / Mac 都有 Arial Black，没有时回退
    lb.fontFamily = 'Arial Black, Arial Rounded MT Bold, Segoe UI Black, sans-serif';
    const ow = o.outlineWidth ?? Math.max(2, Math.round(fontSize / 10));
    lb.enableOutline = ow > 0;
    lb.outlineColor = new Color().fromHEX(o.outline ?? '#2b3a55');
    lb.outlineWidth = ow;
    lb.horizontalAlign = o.align === 'left' ? HorizontalTextAlignment.LEFT
        : o.align === 'right' ? HorizontalTextAlignment.RIGHT : HorizontalTextAlignment.CENTER;
    const ut = n.getComponent(UITransform)!;
    ut.anchorX = o.align === 'left' ? 0 : o.align === 'right' ? 1 : 0.5;
    // Label 要等渲染后才算出尺寸；先给一个估计值，否则 Widget 按 0 高度贴边，文字会被切掉一半
    ut.setContentSize(Math.max(40, text.length * fontSize * 0.6), lb.lineHeight);
    return lb;
}

/** 修改文字后同步估计尺寸（贴边的 Label 用） */
export function setText(lb: Label, text: string) {
    lb.string = text;
    lb.getComponent(UITransform)!.setContentSize(Math.max(40, text.length * lb.fontSize * 0.6), lb.lineHeight);
}

/** 贴边：用 Widget 固定到父节点的某个角或边，横竖屏切换时自动重新贴边 */
export function pin(n: Node, edges: { top?: number; bottom?: number; left?: number; right?: number; hcenter?: number; vcenter?: number }) {
    const w = n.addComponent(Widget);
    if (edges.top !== undefined) { w.isAlignTop = true; w.top = edges.top; }
    if (edges.bottom !== undefined) { w.isAlignBottom = true; w.bottom = edges.bottom; }
    if (edges.left !== undefined) { w.isAlignLeft = true; w.left = edges.left; }
    if (edges.right !== undefined) { w.isAlignRight = true; w.right = edges.right; }
    if (edges.hcenter !== undefined) { w.isAlignHorizontalCenter = true; w.horizontalCenter = edges.hcenter; }
    if (edges.vcenter !== undefined) { w.isAlignVerticalCenter = true; w.verticalCenter = edges.vcenter; }
    // ALWAYS：Canvas 尺寸在启动后才确定（宽屏 / 窗口变化），每帧对齐，节点很少，开销可以忽略
    w.alignMode = Widget.AlignMode.ALWAYS;
    return w;
}
