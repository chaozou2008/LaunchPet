// 所有数值集中在这里，试玩后调整。单位：米、秒、米/秒。
// 第 1 局目标约 80 米：v0=31、最佳角度约 35°–45°，见 DESIGN.md「数值原则」。

export const PHYSICS = {
    gravity: 20,          // 比真实重力大，手感更利落
    drag: 0.0025,         // 二次空气阻力系数：a = -drag * |v| * v
    restitution: 0.55,    // 落地弹跳保留的垂直速度比例
    bounceFriction: 0.9,  // 每次弹跳保留的水平速度比例
    rollFriction: 5,      // 地面滚动减速度
    rollThreshold: 2.5,   // 垂直速度低于这个值不再弹起，转为滚动
    stopSpeed: 0.4,       // 滚动速度低于这个值判定停止
    radius: 0.7,          // 主角碰撞半径（模型最长边 1 米，显示时放大 1.4 倍）
    fixedStep: 1 / 120,
};

export const LAUNCH = {
    baseSpeed: 27,        // 0 级弹弓的初速度（第 1 局约 100 米，见 tools/sim/sim.mjs）
    minAngle: 20,
    maxAngle: 70,
    swingPeriod: 1.6,     // 角度从 20° 摆到 70° 再回来的周期（秒）
    pouch: { x: 0, y: 3.25 },  // 主角坐在弹弓皮兜里时的球心位置（皮兜在模型 1.45 高处，放大 1.9 倍）
    slingshotScale: 1.9,
    slingshotSink: 0,
    pullBack: 0.55,       // 蓄力时主角往后拉的距离
};

export const CAMERA = {
    distance: 11,         // 相机离跑道的距离（z）：弹弓和瞄准弧完整在画面里，主角仍醒目（对比过 8.5 / 11 / 13）
    height: 0.5,
    lead: 4,              // 相机看向主角前方多远
    speedZoom: 0.06,      // 速度越快镜头越远：额外距离 = 速度 * 系数
    heightZoom: 0.7,      // 飞得越高镜头越远，保证地面留在画面里
    smooth: 6,
};

/** 每张地图的背景层：远的先画。depth 越大越远；parallax 越大滚得越快（离得越近） */
export const BACKDROP: Record<string, { texture: string; transparent: boolean; depth: number; parallax: number; lift: number }[]> = {
    meadow: [
        { texture: 'textures/bg_far', transparent: false, depth: 120, parallax: 0.0015, lift: 0.08 },
        { texture: 'textures/bg_mid', transparent: true, depth: 90, parallax: 0.005, lift: -0.06 },
        // 前景虚化草丛：离镜头很近、滚得最快，只露出画面底部，盖住地面前沿
        { texture: 'textures/bg_fg', transparent: true, depth: 4, parallax: 0.08, lift: -0.42 },
    ],
    snow: [
        { texture: 'textures/bg_far_snow', transparent: false, depth: 120, parallax: 0.0015, lift: 0.08 },
        { texture: 'textures/bg_mid_snow', transparent: true, depth: 90, parallax: 0.005, lift: -0.06 },
        { texture: 'textures/bg_fg_snow', transparent: true, depth: 4, parallax: 0.08, lift: -0.42 },
    ],
    beach: [
        { texture: 'textures/bg_far_beach', transparent: false, depth: 120, parallax: 0.0015, lift: 0.08 },
        { texture: 'textures/bg_mid_beach', transparent: true, depth: 90, parallax: 0.005, lift: -0.06 },
        { texture: 'textures/bg_fg_beach', transparent: true, depth: 4, parallax: 0.08, lift: -0.42 },
    ],
};

export const WORLD = {
    tileLength: 10,       // 地面条纹长度（交替两种绿色，用来感知速度）
    tilesAhead: 14,
    groundDepth: 7,       // 地面是一条横向的带子：前面露出土层断面，后面接背景
    groundFront: 2,       // 地面前边缘的 z
    markerEvery: 50,      // 每 50 米一个里程旗
};

// ---------------------------------------------------------------------------
// 阶段 2：升级、金币、道具、地图片段
// ---------------------------------------------------------------------------

export type UpgradeId = 'power' | 'aero' | 'bounce' | 'glider' | 'rocket' | 'magnet';

/** 升级项（DESIGN.md「升级项」表）。price(lv) = round(base * growth^lv)，lv 为当前等级 */
export const UPGRADES: { id: UpgradeId; name: string; desc: string; max: number; base: number; growth: number }[] = [
    { id: 'power', name: 'POWER', desc: '+10% launch speed', max: 25, base: 40, growth: 1.15 },
    { id: 'aero', name: 'AERO', desc: '-5% air drag', max: 20, base: 60, growth: 1.18 },
    { id: 'bounce', name: 'BOUNCE', desc: '+4% bounce', max: 20, base: 80, growth: 1.18 },
    { id: 'glider', name: 'GLIDER', desc: 'Hold to glide', max: 12, base: 120, growth: 1.25 },
    { id: 'rocket', name: 'ROCKET', desc: 'Hold to boost', max: 12, base: 300, growth: 1.25 },
    { id: 'magnet', name: 'MAGNET', desc: '+15% coin reach', max: 12, base: 120, growth: 1.22 },
];

export const UPGRADE_FX = {
    powerPerLevel: 0.1,
    aeroPerLevel: 0.05,
    bouncePerLevel: 0.04,
    gliderBase: 1.5,          // 1 级滑翔时间（秒），之后每级 +0.6
    gliderPerLevel: 0.6,
    gliderFall: 2.0,          // 滑翔时最大下落速度
    rocketBase: 1.0,          // 1 级燃料（秒），之后每级 +20%
    rocketPerLevel: 0.2,
    rocketThrust: 30,         // 推力加速度
    magnetBase: 1.5,          // 金币拾取半径（米）
    magnetPerLevel: 0.15,
};

export const ECONOMY = {
    coinsPerMeter: 1.4,       // 金币 = 距离 × 1.4 + 拾取金币（tools/sim/sim.mjs：第 1 局 78 m、每局约 26 s、中位数第 21 局到 1000 m）
    pickupValue: 1,
    recordBonus: 0.25,        // 破纪录额外 +25%
};

/** 道具尺寸和效果。尺寸是模型缩放后的世界尺寸（米） */
export const PICKUPS = {
    mushroom: { scale: 1.5, halfWidth: 1.35, top: 2.05, bounce: 17, keepVx: 1.05 },
    trampoline: { scale: 1.6, halfWidth: 1.35, top: 0.75, bounce: 23, keepVx: 1.0 },
    ring: { scale: 2.2, radius: 1.7, boostVx: 9, maxVx: 60, liftVy: 4 },
    rock: { scale: 1.3, radius: 0.75, slowVx: 0.55, keepVy: 0.35 },
    cactus: { scale: 1.5, radius: 0.6, height: 2.2, slowVx: 0.6, keepVy: 0.3 },
    coin: { size: 0.9 },
};

export type ItemKind = 'mushroom' | 'trampoline' | 'ring' | 'rock' | 'cactus' | 'coin';

/**
 * 地图片段：每 50 米一段，从池子里随机挑。条目 [种类, 段内 x, y]（y 只对空中的加速环和金币有意义）。
 * 'arc' / 'line' 是金币串的简写：['arc', x0, y0, 数量, 宽度, 高度]，['line', x0, y, 数量, 间距]。
 */
export type SegmentItem = [ItemKind, number, number] | ['arc', number, number, number, number, number] | ['line', number, number, number, number];

export const SEGMENT_LENGTH = 50;
export const FIRST_SEGMENT = 30;     // 起点前 30 米不放道具

export const SEGMENTS: { minDistance: number; items: SegmentItem[] }[] = [
    { minDistance: 0, items: [['mushroom', 18, 0], ['arc', 12, 3, 7, 12, 4]] },
    { minDistance: 0, items: [['line', 8, 2, 6, 1.6], ['trampoline', 32, 0], ['arc', 30, 4, 6, 10, 6]] },
    { minDistance: 0, items: [['ring', 22, 5], ['line', 14, 5, 10, 1.6]] },
    { minDistance: 0, items: [['rock', 15, 0], ['mushroom', 36, 0], ['arc', 32, 3, 6, 10, 4]] },
    { minDistance: 60, items: [['arc', 5, 2, 8, 16, 5], ['cactus', 38, 0]] },
    { minDistance: 60, items: [['mushroom', 12, 0], ['mushroom', 30, 0], ['line', 18, 7, 8, 1.5]] },
    { minDistance: 120, items: [['trampoline', 10, 0], ['ring', 30, 8], ['line', 24, 8, 8, 1.6], ['rock', 44, 0]] },
    { minDistance: 120, items: [['cactus', 14, 0], ['ring', 28, 4], ['arc', 34, 3, 6, 10, 5]] },
];

/** 宠物（纯外观，DESIGN.md「皮肤」）。id = 模型名（resources/models/<id>.glb），头像在 textures/pets/<id>.png */
export const PETS: { id: string; name: string; price: number }[] = [
    { id: 'pet_hamster', name: 'HAMSTER', price: 0 },
    { id: 'pet_cat', name: 'KITTY', price: 500 },
    { id: 'pet_penguin', name: 'PENGUIN', price: 1000 },
    { id: 'pet_pig', name: 'PIGGY', price: 2000 },
    { id: 'pet_pufferfish', name: 'PUFFER', price: 3000 },
];

// ---------------------------------------------------------------------------
// 地图（DESIGN.md「地图与目标」；太空地图按决定不做）
// ---------------------------------------------------------------------------

export type MapId = 'meadow' | 'snow' | 'beach';

export interface MapDef {
    id: MapId;
    name: string;
    unlock: number;              // 单局最佳达到多少米解锁
    backdrop: string;            // BACKDROP 的键
    ground: string;              // 地面贴图（resources 路径）
    groundSeamless?: boolean;    // 地面贴图本身无缝：用普通重复（默认镜像重复）
    lip: string; dirt: string; dirtDark: string;   // 地面前沿、土层断面颜色
    trees: string[];             // 后排贴片（textures/sprites/<name>）
    bushes: string[];            // 中排 / 前排贴片
    models: Partial<Record<ItemKind, string>>;      // 道具模型替换（雪山：仙人掌 → 雪人）
    rollFriction: number;        // 地面滚动减速度（冰雪更滑）
    bounceFriction: number;      // 每次落地保留的水平速度
    sky: string;                 // 相机清屏色（背景图没铺到的地方）
    sun: string;                 // 主光颜色
}

export const MAPS: Record<MapId, MapDef> = {
    meadow: {
        id: 'meadow', name: 'MEADOW', unlock: 0, backdrop: 'meadow', ground: 'textures/grass',
        lip: '#62b445', dirt: '#c98d55', dirtDark: '#a8703f',
        trees: ['tree_0', 'pine_0', 'tree_1', 'pine_1', 'tree_2', 'pine_2', 'tree_3', 'pine_3'],
        bushes: ['bush_0', 'bush_2', 'bush_4', 'bush_5'],
        models: {},
        rollFriction: 5, bounceFriction: 0.9, sky: '#9fd4ff', sun: '#fff4e2',
    },
    snow: {
        id: 'snow', name: 'SNOWY PEAKS', unlock: 1000, backdrop: 'snow', ground: 'textures/snow',
        lip: '#eaf4ff', dirt: '#a9bfd9', dirtDark: '#8aa3c4',
        trees: ['snowpine_0', 'snowpine_1', 'snowpine_2', 'snowpine_3'],
        bushes: ['snowbit_0', 'snowbit_1', 'snowbit_2', 'snowbit_3', 'snowbit_4', 'snowbit_5'],
        models: { cactus: 'snowman' },
        rollFriction: 2.2, bounceFriction: 0.93, sky: '#cfe6ff', sun: '#eef4ff',
    },
    // 海滩：压实的湿沙，落地弹得更活（保留更多水平速度），滚动阻力介于草地和冰雪之间；障碍换成沙堡
    beach: {
        id: 'beach', name: 'SUNNY BEACH', unlock: 2000, backdrop: 'beach', ground: 'textures/sand', groundSeamless: true,
        lip: '#f6e0a6', dirt: '#dcae70', dirtDark: '#bf8f55',
        trees: ['palm_0', 'palm_1', 'palm_2', 'palm_3'],
        bushes: ['beachbit_1', 'beachbit_2', 'beachbit_3', 'beachbit_4', 'beachbit_5'],
        models: { cactus: 'sandcastle' },
        rollFriction: 3.5, bounceFriction: 0.95, sky: '#a8e3ff', sun: '#fff3dc',
    },
};

export const MAP_ORDER: MapId[] = ['meadow', 'snow', 'beach'];
