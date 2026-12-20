import {
    Color, EffectAsset, instantiate, Layers, Material, Mesh, MeshRenderer, Node, Prefab, primitives, resources,
    Texture2D, utils, Vec3, Vec4,
} from 'cc';

// 3D 表现的基础工具：卡通材质、无光照材质、内置几何体、GLB 预制体加载（并转成卡通材质）。
//
// 命令行构建的包里，effect 只有被某个材质资源依赖时才会打包和加载，所以不能直接用 effectName 初始化材质。
// assets/resources/materials/toon.mtl、unlit.mtl 是手写的"载体"材质，启动时加载它们，再用它们的 effectAsset 新建材质。

let toonEffect: EffectAsset | null = null;
let unlitEffect: EffectAsset | null = null;
let blobTex: Texture2D | null = null;

function load<T>(path: string, type: new (...a: any[]) => T): Promise<T | null> {
    return new Promise((res) => resources.load(path, type as any, (err, a) => res(err ? null : (a as T))));
}

export async function initArt() {
    const [toon, unlit, blob] = await Promise.all([
        load('materials/toon', Material), load('materials/unlit', Material), load('textures/blob/texture', Texture2D),
    ]);
    toonEffect = toon?.effectAsset ?? null;
    unlitEffect = unlit?.effectAsset ?? null;
    blobTex = blob;
    if (!toonEffect || !unlitEffect) console.error('[art] toon/unlit carrier materials missing');
}

export function loadTexture(path: string): Promise<Texture2D | null> {
    return load(`${path}/texture`, Texture2D);
}

/**
 * '#rrggbb' → 材质颜色。当前管线（内置前向、LDR）在 gamma 空间着色，材质颜色直接用 sRGB 值；
 * 按线性换算反而会让颜色变暗、过饱和（踩过）。
 */
export function linear(hex: string): Vec4 {
    const c = new Color().fromHEX(hex);
    return new Vec4(c.r / 255, c.g / 255, c.b / 255, 1);
}

/** GLB 导入的颜色是线性值，转回 sRGB 再交给卡通材质 */
const linToSrgb = (v: number) => Math.pow(Math.max(0, v), 1 / 2.2);

export interface ToonOpts {
    outline?: number;       // 描边宽度（0 = 不描边）
    texture?: Texture2D | null;
    soft?: boolean;         // 柔和明暗（宠物用：贴图里已烘焙了光影，再叠硬明暗会发平发脏）
}

const toonCache = new Map<string, Material>();

/**
 * 卡通材质：两档明暗、暗部偏冷（蓝紫），亮暗交界有一点柔化；可带贴图（贴图同时用于暗部，保留 Tripo 模型的花纹）。
 * col 为 sRGB 颜色（0–1）。
 */
export function toonMat(col: Vec4, o: ToonOpts = {}): Material {
    const outline = o.outline ?? 2.5;
    const key = `${col.x.toFixed(3)},${col.y.toFixed(3)},${col.z.toFixed(3)}|${outline}|${o.texture?.uuid ?? ''}|${!!o.soft}`;
    const hit = toonCache.get(key);
    if (hit) return hit;
    const m = new Material();
    const tex = !!o.texture;
    m.initialize({
        effectAsset: toonEffect!,
        defines: {
            USE_OUTLINE_PASS: outline > 0,
            USE_BASE_COLOR_MAP: tex,
            BASE_COLOR_MAP_AS_SHADE_MAP_1: tex,
            BASE_COLOR_MAP_AS_SHADE_MAP_2: tex,
        },
    });
    if (o.soft) {
        // 亮部略提亮，暗部只轻微压暗偏冷，过渡很宽：保留贴图本身的体积感
        m.setProperty('mainColor', new Vec4(col.x * 1.08, col.y * 1.06, col.z * 1.04, 1));
        m.setProperty('shadeColor1', new Vec4(col.x * 0.9, col.y * 0.9, col.z * 0.98, 1));
        m.setProperty('shadeColor2', new Vec4(col.x * 0.76, col.y * 0.76, col.z * 0.9, 1));
        m.setProperty('baseStep', 0.45);
        m.setProperty('baseFeather', 0.45);
        m.setProperty('shadeStep', 0.1);
        m.setProperty('shadeFeather', 0.4);
        m.setProperty('specular', new Vec4(1, 1, 1, 0.25));
    } else {
        m.setProperty('mainColor', col);
        // 暗部：压暗并偏冷，避免发黑发灰
        m.setProperty('shadeColor1', new Vec4(col.x * 0.62, col.y * 0.66, col.z * 0.86, 1));
        m.setProperty('shadeColor2', new Vec4(col.x * 0.42, col.y * 0.46, col.z * 0.68, 1));
        m.setProperty('baseStep', 0.52);
        m.setProperty('baseFeather', 0.12);
        m.setProperty('shadeStep', 0.2);
        m.setProperty('shadeFeather', 0.12);
        m.setProperty('specular', new Vec4(1, 1, 1, 0.12));
    }
    if (tex) m.setProperty('mainTexture', o.texture!);
    if (outline > 0) {
        m.setProperty('lineWidth', outline, 0);
        // 描边颜色在 shader 里按 sRGB 处理：用本色压暗
        m.setProperty('baseColor', new Color(
            Math.round(255 * col.x * 0.35), Math.round(255 * col.y * 0.3), Math.round(255 * col.z * 0.4), 255), 0);
    }
    toonCache.set(key, m);
    return m;
}

export function toonHex(hex: string, o: ToonOpts = {}) { return toonMat(linear(hex), o); }

/** 无光照材质（背景层、阴影贴片）；transparent 用 technique 1（半透明混合，不写深度） */
export function unlitMat(tex: Texture2D, transparent: boolean, tint = new Vec4(1, 1, 1, 1)): Material {
    const m = new Material();
    m.initialize({ effectAsset: unlitEffect!, technique: transparent ? 1 : 0, defines: { USE_TEXTURE: true } });
    m.setProperty('mainTexture', tex);
    m.setProperty('mainColor', tint);
    return m;
}

/** 无光照 + alpha 测试（手绘贴片：写深度、不用排序，互相遮挡正确） */
export function cutoutMat(tex: Texture2D): Material {
    const m = new Material();
    m.initialize({ effectAsset: unlitEffect!, technique: 0, defines: { USE_TEXTURE: true, USE_ALPHA_TEST: true } });
    m.setProperty('mainTexture', tex);
    m.setProperty('alphaThreshold', 0.45);
    m.setProperty('tilingOffset', new Vec4(1, -1, 0, 1));   // 内置平面的 V 方向和图片相反
    return m;
}

/** 纯色无光照（半透明），用于拖尾等特效 */
export function flatMat(hex: string, alpha = 1): Material {
    const m = new Material();
    m.initialize({ effectAsset: unlitEffect!, technique: 1 });
    const v = linear(hex);
    m.setProperty('mainColor', new Vec4(v.x, v.y, v.z, alpha));
    return m;
}

const spriteCache = new Map<string, { tex: Texture2D; mat: Material } | null>();

/** 加载手绘贴片（textures/sprites/<name>.png） */
export async function loadSprite(name: string) {
    if (spriteCache.has(name)) return spriteCache.get(name)!;
    const tex = await loadTexture(`textures/sprites/${name}`);
    const v = tex ? { tex, mat: cutoutMat(tex) } : null;
    spriteCache.set(name, v);
    return v;
}

/** 立在地面上的手绘贴片：底边中点在 parent 原点，高 height 米 */
export function billboard(parent: Node, sp: { tex: Texture2D; mat: Material }, height: number): Node {
    const n = quad(parent, sp.mat);
    const w = height * sp.tex.width / sp.tex.height;
    n.setScale(w, height, 1);
    n.setPosition(0, height / 2, 0);
    return n;
}

const meshes = new Map<string, Mesh>();
function mesh(key: string, make: () => primitives.IGeometry): Mesh {
    let m = meshes.get(key);
    if (!m) {
        m = utils.MeshUtils.createMesh(make());
        meshes.set(key, m);
    }
    return m;
}

function render(node: Node, m: Mesh, mat: Material) {
    const mr = node.addComponent(MeshRenderer);
    mr.mesh = m;
    mr.setSharedMaterial(mat, 0);
    mr.shadowCastingMode = MeshRenderer.ShadowCastingMode.OFF;
    mr.receiveShadow = MeshRenderer.ShadowReceivingMode.OFF;
    return mr;
}

export function node3d(name: string, parent?: Node | null): Node {
    const n = new Node(name);
    n.layer = Layers.Enum.DEFAULT;
    if (parent) parent.addChild(n);
    return n;
}

export function box(parent: Node, w: number, h: number, d: number, hex: string, outline = 0): Node {
    const n = node3d('box', parent);
    render(n, mesh(`box${w},${h},${d}`, () => primitives.box({ width: w, height: h, length: d })), toonHex(hex, { outline }));
    return n;
}

/** 带指定材质的长方体（例如贴了草地贴图的地面） */
export function boxWith(parent: Node, w: number, h: number, d: number, mat: Material): Node {
    const n = node3d('box', parent);
    render(n, mesh(`box${w},${h},${d}`, () => primitives.box({ width: w, height: h, length: d })), mat);
    return n;
}

export function sphere(parent: Node, r: number, hex: string, outline = 2.5): Node {
    const n = node3d('sphere', parent);
    render(n, mesh(`sph${r}`, () => primitives.sphere(r, { segments: 24 })), toonHex(hex, { outline }));
    return n;
}

export function cylinder(parent: Node, rTop: number, rBottom: number, h: number, hex: string): Node {
    const n = node3d('cyl', parent);
    render(n, mesh(`cyl${rTop},${rBottom},${h}`, () => primitives.cylinder(rTop, rBottom, h, { radialSegments: 12 })), toonHex(hex));
    return n;
}

export function cone(parent: Node, r: number, h: number, hex: string): Node {
    const n = node3d('cone', parent);
    render(n, mesh(`cone${r},${h}`, () => primitives.cone(r, h, { radialSegments: 10 })), toonHex(hex));
    return n;
}

/** 平面（XY 平面、朝 +Z），用于背景层 */
export function quad(parent: Node, mat: Material): Node {
    const n = node3d('quad', parent);
    render(n, mesh('quad', () => primitives.quad()), mat);
    return n;
}

let blobMat: Material | null = null;
/** 柔和的圆形接触阴影：平躺在地面上，size 为直径 */
export function blobShadow(parent: Node, size: number): Node {
    if (!blobTex) return node3d('noshadow', parent);
    blobMat ??= unlitMat(blobTex, true);
    const n = quad(parent, blobMat);
    n.name = 'shadow';
    n.setRotationFromEuler(-90, 0, 0);
    n.setScale(size, size, 1);
    return n;
}

// ---------- GLB 模型 ----------

const prefabs = new Map<string, Prefab | null>();

/** 加载 resources/models/<name>.glb 的预制体（子资源路径 models/<name>/<name>）。找不到返回 null，调用方用占位体。 */
export async function loadModel(name: string): Promise<Prefab | null> {
    if (prefabs.has(name)) return prefabs.get(name)!;
    const p = (await load(`models/${name}/${name}`, Prefab)) ?? (await load(`models/${name}`, Prefab));
    if (!p) console.warn(`[art] model ${name} not found, using placeholder`);
    prefabs.set(name, p);
    return p;
}

const converted = new Map<string, Material>();

/** 把 GLB 导入的标准材质换成卡通材质：沿用原来的颜色（albedoScale × mainColor）和贴图 */
function toToon(src: Material, outline: number): Material {
    const key = `${src.uuid || src.name}|${outline}`;
    const hit = converted.get(key);
    if (hit) return hit;
    const a = (src.getProperty('albedoScale') as Vec3 | null) ?? new Vec3(1, 1, 1);
    const mc = src.getProperty('mainColor') as Color | Vec4 | null;
    const base = mc instanceof Color ? new Vec4(mc.r / 255, mc.g / 255, mc.b / 255, 1)
        : mc ? new Vec4(mc.x, mc.y, mc.z, 1) : new Vec4(1, 1, 1, 1);
    const hasTex = !!src.passes[0]?.defines?.USE_ALBEDO_MAP;
    const tex = hasTex ? (src.getProperty('mainTexture') as Texture2D | null) : null;
    const m = toonMat(new Vec4(linToSrgb(a.x * base.x), linToSrgb(a.y * base.y), linToSrgb(a.z * base.z), 1), { outline, texture: tex, soft: !!tex });
    converted.set(key, m);
    return m;
}

/** 实例化模型并换成卡通材质 */
export function spawn(prefab: Prefab, parent: Node, outline = 2.5): Node {
    const n = instantiate(prefab);
    parent.addChild(n);
    for (const mr of n.getComponentsInChildren(MeshRenderer)) {
        mr.shadowCastingMode = MeshRenderer.ShadowCastingMode.OFF;
        mr.sharedMaterials.forEach((m, i) => { if (m) mr.setSharedMaterial(toToon(m, outline), i); });
    }
    return n;
}
