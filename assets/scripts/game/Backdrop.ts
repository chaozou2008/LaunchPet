import { Material, Node, Texture2D, Vec4, view } from 'cc';
import { BACKDROP } from '../config/balance';
import { loadTexture, quad, unlitMat } from './Art';

interface Layer {
    node: Node;
    mat: Material;
    depth: number;
    parallax: number;   // 相机每移动 1 米，贴图滚动多少个贴图宽度
    lift: number;       // 上下偏移（占画面高度的比例）
}

/**
 * 分层手绘背景（AI 生成，见 tools/gen_bg.py / prep_bg.py）。
 * 每层是挂在相机下面的一块平面，始终铺满画面；视差靠滚动 UV 实现。贴图用镜像重复，左右天然无缝。
 */
export class Backdrop {
    private layers: Layer[] = [];
    private tiling = new Vec4(1, 1, 0, 0);

    constructor(private camNode: Node, private fov: number) {}

    /** 换地图前清掉当前的背景层 */
    clear() {
        for (const l of this.layers) l.node.destroy();
        this.layers.length = 0;
    }

    async load(map: string) {
        const defs = BACKDROP[map];
        for (const d of defs) {
            const tex = await loadTexture(d.texture);
            if (!tex) { console.warn(`[backdrop] ${d.texture} missing`); continue; }
            tex.setWrapMode(Texture2D.WrapMode.MIRRORED_REPEAT, Texture2D.WrapMode.CLAMP_TO_EDGE);
            tex.setFilters(Texture2D.Filter.LINEAR, Texture2D.Filter.LINEAR);
            const mat = unlitMat(tex, d.transparent);
            const node = quad(this.camNode, mat);
            node.name = `bg_${d.texture}`;
            this.layers.push({ node, mat, depth: d.depth, parallax: d.parallax, lift: d.lift });
        }
    }

    /** 每帧调用：按相机位置滚动贴图，按画面比例铺满 */
    update(cameraX: number) {
        const vis = view.getVisibleSize();
        const aspect = vis.width / vis.height;
        for (const l of this.layers) {
            const h = 2 * l.depth * Math.tan((this.fov / 2) * Math.PI / 180) * 1.02;
            const w = h * aspect;
            l.node.setPosition(0, h * l.lift, -l.depth);
            l.node.setScale(w, h, 1);
            // 贴图是 2:1，按画面比例决定横向重复次数，保证不拉伸
            // 内置平面的 V 方向和图片相反：纵向 -1 翻转
            this.tiling.set(aspect / 2, -1, cameraX * l.parallax, 1);
            l.mat.setProperty('tilingOffset', this.tiling);
        }
    }
}
