import { Material, Node, Texture2D, Vec4 } from 'cc';
import { WORLD } from '../config/balance';
import { billboard, blobShadow, box, boxWith, cylinder, loadSprite, node3d, toonHex, toonMat } from './Art';

const GRASS = '#8bd65f';               // 没有草地贴图时的颜色
const GRASS_TILE = 4;                  // 草地贴图每 4 米重复一次
const LIP = '#62b445';                 // 草皮前沿
const DIRT = '#c98d55';                // 土层断面
const DIRT_DARK = '#a8703f';

const TREES = ['tree_0', 'pine_0', 'tree_1', 'pine_1', 'tree_2', 'pine_2', 'tree_3', 'pine_3'];
const BUSHES = ['bush_0', 'bush_2', 'bush_4', 'bush_5'];   // bush_1 / bush_3 的粉花抠图后半透明，不用

interface Row { nodes: Node[]; gap: number; z: (i: number) => number }

/**
 * 侧视的地面带：草皮顶面（手绘草地贴图）+ 前沿草边 + 土层断面；
 * 装饰全部是和背景同一画风的 AI 手绘贴片（tools/gen_art.py + cut_sprites.py）：后排树、中排灌木、前排花丛。
 * 3D 模型只留给能交互的东西（主角、弹弓、道具）。全部对象池循环使用。
 */
export class World {
    readonly root: Node;
    private tiles: Node[] = [];
    private markers: Node[] = [];
    private rows: Row[] = [];
    private firstTile = NaN;

    constructor(parent: Node, grassTex: Texture2D | null) {
        this.root = node3d('World', parent);
        const L = WORLD.tileLength, D = WORLD.groundDepth;
        const grass = this.grassMat(grassTex, L, D);
        for (let i = 0; i < WORLD.tilesAhead + 4; i++) {
            const t = node3d('tile', this.root);
            boxWith(t, L, 0.5, D, grass);
            box(t, L, 0.35, 0.4, LIP).setPosition(0, 0.1, D / 2 + 0.05);   // 顶面略高出草皮，像一圈草边
            box(t, L, 30, D - 0.4, DIRT).setPosition(0, -15.25, -0.2);
            box(t, L, 0.5, 0.05, DIRT_DARK).setPosition(0, -1.6, D / 2 - 0.15);   // 土层里的一道深色岩层
            this.tiles.push(t);
        }
        for (let i = 0; i < 4; i++) this.markers.push(this.makeMarker());
        // 后排树：高 4–5.5 米，离跑道 2–3.4 米
        this.rows.push(this.makeRow(16, 6, (i) => -3.0 - ((i * 29) % 4) * 0.6));
        // 中排灌木：紧贴跑道后侧
        this.rows.push(this.makeRow(10, 9, (i) => -0.9 - ((i * 13) % 3) * 0.2));
        // 前排花丛：跑道前沿，部分被前景虚化层盖住
        this.rows.push(this.makeRow(10, 10, (i) => 1.5 + ((i * 17) % 3) * 0.12));
        void this.loadSprites();
        this.update(0);
    }

    /** 草地：手绘贴图 + 卡通明暗；镜像重复避免接缝 */
    private grassMat(tex: Texture2D | null, L: number, D: number): Material {
        if (!tex) return toonHex(GRASS, { outline: 0 });
        tex.setWrapMode(Texture2D.WrapMode.MIRRORED_REPEAT, Texture2D.WrapMode.MIRRORED_REPEAT);
        const m = toonMat(new Vec4(1, 1, 1, 1), { outline: 0, texture: tex });
        m.setProperty('tilingOffset', new Vec4(L / GRASS_TILE, D / GRASS_TILE, 0, 0));
        return m;
    }

    private makeMarker(): Node {
        const m = node3d('marker', this.root);
        cylinder(m, 0.06, 0.06, 2.6, '#ffffff').setPosition(0, 1.3, 0);
        box(m, 0.9, 0.55, 0.06, '#ff5a5a', 2).setPosition(0.47, 2.3, 0);
        blobShadow(m, 0.8).setPosition(0, 0.02, 0);
        return m;
    }

    private makeRow(count: number, gap: number, z: (i: number) => number): Row {
        const nodes: Node[] = [];
        for (let i = 0; i < count; i++) nodes.push(node3d('deco', this.root));
        return { nodes, gap, z };
    }

    private async loadSprites() {
        const trees = await Promise.all(TREES.map(loadSprite));
        const bushes = await Promise.all(BUSHES.map(loadSprite));
        const [back, mid, front] = this.rows;
        back.nodes.forEach((n, i) => {
            const sp = trees[i % trees.length];
            if (!sp) return;
            const pine = TREES[i % TREES.length].startsWith('pine');
            const h = (pine ? 3.8 : 3.0) + ((i * 37) % 10) / 12;
            billboard(n, sp, h);
            blobShadow(n, h * 0.55).setPosition(0, 0.02, 0);
        });
        mid.nodes.forEach((n, i) => {
            const sp = bushes[i % bushes.length];
            if (!sp) return;
            billboard(n, sp, 0.8 + ((i * 23) % 5) / 12);
            blobShadow(n, 1.6).setPosition(0, 0.02, 0);
        });
        front.nodes.forEach((n, i) => {
            const sp = bushes[(i + 2) % bushes.length];
            if (!sp) return;
            billboard(n, sp, 0.7 + ((i * 31) % 4) / 12);
        });
        this.placeAll(true);
    }

    /** 把落到镜头后面的装饰挪到前面去（伪随机间距，看起来不规则） */
    private recycle(row: Row, force: boolean) {
        const span = row.nodes.length * row.gap;
        const minX = this.firstTile * WORLD.tileLength - 15;
        row.nodes.forEach((d, i) => {
            let x = force ? i * row.gap + ((i * 53) % 5) - 12 : d.position.x;
            while (x < minX) x += span;
            if (force || x !== d.position.x) d.setPosition(x, 0, row.z(i));
        });
    }

    private placeAll(force = false) {
        for (const r of this.rows) this.recycle(r, force);
    }

    /** 根据相机所在的 x 回收和摆放地面 */
    update(cameraX: number) {
        const L = WORLD.tileLength;
        const first = Math.floor(cameraX / L) - 3;
        if (first === this.firstTile) return;
        this.firstTile = first;
        this.tiles.forEach((t, i) => {
            const idx = first + i;
            t.setPosition(idx * L + L / 2, -0.25, WORLD.groundFront - WORLD.groundDepth / 2);
        });
        const step = WORLD.markerEvery;
        const m0 = Math.max(1, Math.floor((first * L) / step));
        this.markers.forEach((m, i) => m.setPosition((m0 + i) * step, 0, -0.5));
        this.placeAll();
    }
}
